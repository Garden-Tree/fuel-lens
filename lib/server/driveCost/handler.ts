/**
 * /api/drive-cost/* の本体。places = 地名の候補、place = 候補の座標、point = 地図で選んだ地点の地名、route = 距離と高速代。
 * どれもログイン不要。検査の順序は 鍵 → Origin → JSON → 入力 → 回数の上限 → Google。
 * 地名・座標・IP はログに出さない。Google のエラーの本文は画面に返さない。
 */
import { hostFromUrl, isAllowedOrigin } from "@/lib/analyze";
import {
  PLACE_QUERY_MAX,
  PLACE_QUERY_MIN,
  isPlaceId,
  parseJstDeparture,
  parseLatLng,
  type DriveCostErrorResponse,
  type DriveRoute,
  type PlaceLocationResponse,
  type PlacesResponse,
  type PointNameResponse,
} from "@/lib/driveCost";
import { clientIpOf } from "../analyze/rateLimit";
import type { DriveCostKeys } from "./keys";
import type { DriveCostApi, DriveCostLimiters } from "./limits";

export type DriveCostDeps = {
  keys: DriveCostKeys | null;
  limiters: DriveCostLimiters;
  /** リバースプロキシ経由で Host が公開ホストと違うときに許可する URL */
  appUrl?: string;
  fetch: typeof fetch;
  now: () => number;
  log: (...args: unknown[]) => void;
};

const TIMEOUT_MS = 15_000;
const FAILED = "取得できませんでした。時間をおいてもう一度お試しください。";
const BUSY_TODAY = "今日の受付の上限に達しました。明日もう一度お試しください。";

const fail = (status: number, error: string, headers?: Record<string, string>) =>
  Response.json({ error } satisfies DriveCostErrorResponse, { status, headers });

type Body = Record<string, unknown>;

/** 鍵・Origin・JSON を確かめる。問題があれば Response を返す */
async function open(req: Request, deps: DriveCostDeps): Promise<Response | { key: string; body: Body }> {
  if (!deps.keys) return fail(404, "見つかりません。");
  const hosts = [req.headers.get("host"), req.headers.get("x-forwarded-host"), hostFromUrl(deps.appUrl)];
  if (!isAllowedOrigin(req.headers.get("origin"), hosts)) return fail(403, "不正なリクエスト元です。");
  const body: unknown = await req.json().catch(() => null);
  if (!body || typeof body !== "object") return fail(400, "リクエストの形式が正しくありません。");
  return { key: deps.keys.server, body: body as Body };
}

/** 回数の上限。IP ごとを先に見て、1 人の連打が全体の回数を減らさないようにする */
async function limit(req: Request, deps: DriveCostDeps, api: DriveCostApi): Promise<Response | null> {
  const ip = `ip:${clientIpOf(req.headers)}`;
  const { ipMinute, ipRouteDay, daily } = deps.limiters;
  const minute = await ipMinute.consume(ip, deps.now());
  if (!minute.allowed) {
    return fail(429, "操作が多すぎます。1分ほど待ってからお試しください。", { "Retry-After": String(minute.retryAfterSec) });
  }
  const checks = [...(api === "route" ? [{ limiter: ipRouteDay, key: ip }] : []), { limiter: daily[api], key: "all" }];
  for (const { limiter, key } of checks) {
    const result = await limiter.consume(key, deps.now());
    if (!result.allowed) {
      if (key === "all") deps.log(`[drive-cost] ${api} の 1 日の上限に達しました`);
      return fail(429, BUSY_TODAY, { "Retry-After": String(result.retryAfterSec) });
    }
  }
  return null;
}

/** Google の API を呼ぶ。body があれば POST、無ければ GET */
async function callGoogle(deps: DriveCostDeps, url: string, key: string, fieldMask: string, body?: unknown): Promise<unknown | Response> {
  try {
    const res = await deps.fetch(url, {
      method: body ? "POST" : "GET",
      headers: { "Content-Type": "application/json", "X-Goog-Api-Key": key, "X-Goog-FieldMask": fieldMask },
      body: body ? JSON.stringify(body) : undefined,
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (res.ok) return await res.json();
    // 本文には送った地名や座標が入ることがあるので、状態だけを記録する
    const error = (await res.json().catch(() => null)) as { error?: { status?: string } } | null;
    deps.log("[drive-cost] Google API のエラー:", res.status, error?.error?.status);
    return res.status === 429 ? fail(429, BUSY_TODAY) : fail(502, FAILED);
  } catch (e) {
    deps.log("[drive-cost] Google API に接続できません:", e instanceof Error ? e.name : "不明なエラー");
    return fail(502, FAILED);
  }
}

/** 候補の検索から座標の取得までを 1 回の検索として数えてもらうための ID。形が違えば付けない */
const sessionTokenOf = (value: unknown) => (typeof value === "string" && /^[A-Za-z0-9_-]{8,36}$/.test(value) ? value : undefined);

type AutocompleteJson = {
  suggestions?: {
    placePrediction?: { placeId?: string; structuredFormat?: { mainText?: { text?: string }; secondaryText?: { text?: string } } };
  }[];
};

export async function handlePlaces(req: Request, deps: DriveCostDeps): Promise<Response> {
  const opened = await open(req, deps);
  if (opened instanceof Response) return opened;
  const query = typeof opened.body.query === "string" ? opened.body.query.trim() : "";
  if (query.length < PLACE_QUERY_MIN || query.length > PLACE_QUERY_MAX) return fail(400, "地名を2文字以上で入力してください。");
  const limited = await limit(req, deps, "places");
  if (limited) return limited;
  const json = await callGoogle(
    deps,
    "https://places.googleapis.com/v1/places:autocomplete",
    opened.key,
    "suggestions.placePrediction.placeId,suggestions.placePrediction.structuredFormat",
    { input: query, languageCode: "ja", regionCode: "jp", includedRegionCodes: ["jp"], sessionToken: sessionTokenOf(opened.body.session) }
  );
  if (json instanceof Response) return json;
  const places = ((json as AutocompleteJson).suggestions ?? []).flatMap(({ placePrediction: p }) => {
    const name = p?.structuredFormat?.mainText?.text;
    return name && isPlaceId(p?.placeId) ? [{ placeId: p.placeId, name, area: p.structuredFormat?.secondaryText?.text ?? "" }] : [];
  });
  return Response.json({ places } satisfies PlacesResponse);
}

export async function handlePlace(req: Request, deps: DriveCostDeps): Promise<Response> {
  const opened = await open(req, deps);
  if (opened instanceof Response) return opened;
  const { placeId, session } = opened.body;
  if (!isPlaceId(placeId)) return fail(400, "場所を候補から選んでください。");
  const limited = await limit(req, deps, "place");
  if (limited) return limited;
  const token = sessionTokenOf(session);
  const url = `https://places.googleapis.com/v1/places/${placeId}?languageCode=ja${token ? `&sessionToken=${token}` : ""}`;
  const json = await callGoogle(deps, url, opened.key, "location");
  if (json instanceof Response) return json;
  const found = (json as { location?: { latitude?: number; longitude?: number } }).location;
  const location = parseLatLng({ lat: found?.latitude, lng: found?.longitude });
  return location ? Response.json({ location } satisfies PlaceLocationResponse) : fail(404, "場所が見つかりませんでした。");
}

type GeocodeJson = { results?: { addressComponents?: { longText?: string; types?: string[] }[] }[] };

/** 逆ジオコーディングの応答から「名古屋市中村区名駅」「愛知県」を作る。市区町村が無ければ null（海の上など） */
export function parsePointName(json: unknown): PointNameResponse | null {
  for (const { addressComponents = [] } of (json as GeocodeJson | null)?.results ?? []) {
    const text = (type: string) => addressComponents.find((c) => c.types?.includes(type))?.longText ?? "";
    const locality = text("locality");
    if (locality) return { name: `${locality}${text("sublocality_level_1")}${text("sublocality_level_2")}`, area: text("administrative_area_level_1") };
  }
  return null;
}

export async function handlePoint(req: Request, deps: DriveCostDeps): Promise<Response> {
  const opened = await open(req, deps);
  if (opened instanceof Response) return opened;
  const location = parseLatLng(opened.body.location);
  if (!location) return fail(400, "日本国内の場所を選んでください。");
  const limited = await limit(req, deps, "point");
  if (limited) return limited;
  const url = `https://geocode.googleapis.com/v4/geocode/location/${location.lat},${location.lng}?languageCode=ja&regionCode=jp`;
  const json = await callGoogle(deps, url, opened.key, "results.addressComponents");
  if (json instanceof Response) return json;
  const point = parsePointName(json);
  return point ? Response.json(point) : fail(404, "地名が見つかりませんでした。");
}

type RoutesJson = {
  routes?: {
    distanceMeters?: number;
    duration?: string;
    description?: string;
    polyline?: { encodedPolyline?: string };
    travelAdvisory?: { tollInfo?: { estimatedPrice?: { currencyCode?: string; units?: string }[] } };
  }[];
};

/** Routes API の応答を読む。tollInfo が無ければ有料道路なし（0 円）、あっても金額が無ければ不明（null） */
export function parseDriveRoute(json: unknown): DriveRoute | null {
  const route = (json as RoutesJson | null)?.routes?.[0];
  if (!route?.distanceMeters) return null;
  const tollInfo = route.travelAdvisory?.tollInfo;
  const yen = Number(tollInfo?.estimatedPrice?.find((p) => p.currencyCode === "JPY")?.units);
  return {
    km: Math.round(route.distanceMeters / 100) / 10,
    durationMin: Math.round((Number.parseFloat(route.duration ?? "") || 0) / 60),
    // Google は新東名・新名神を法令上の名前で返すので、標識の名前にする
    via: (route.description ?? "")
      .replaceAll(" と ", "・")
      .replaceAll("第二東海自動車道", "新東名高速道路")
      .replaceAll("近畿自動車道名古屋神戸線", "新名神高速道路"),
    toll: !tollInfo ? 0 : Number.isFinite(yen) ? yen : null,
    polyline: route.polyline?.encodedPolyline ?? "",
  };
}

/** 受け取った地点を Routes API の形にする。形が違えば null */
function waypointOf(value: unknown): { placeId: string } | { location: { latLng: { latitude: number; longitude: number } } } | null {
  if (!value || typeof value !== "object") return null;
  const { placeId, location } = value as Record<string, unknown>;
  if (isPlaceId(placeId)) return { placeId };
  const at = parseLatLng(location);
  return at && { location: { latLng: { latitude: at.lat, longitude: at.lng } } };
}

export async function handleRoute(req: Request, deps: DriveCostDeps): Promise<Response> {
  const opened = await open(req, deps);
  if (opened instanceof Response) return opened;
  const origin = waypointOf(opened.body.origin);
  const destination = waypointOf(opened.body.destination);
  if (!origin || !destination) return fail(400, "出発地と目的地を、地図か候補から選んでください。");
  if (JSON.stringify(origin) === JSON.stringify(destination)) return fail(400, "出発地と目的地に別の場所を選んでください。");
  const at = parseJstDeparture(opened.body.departure);
  if (!at || at.getTime() <= deps.now()) return fail(400, "出発日時には、今より後の日時を入れてください。");
  const limited = await limit(req, deps, "route");
  if (limited) return limited;
  const json = await callGoogle(
    deps,
    "https://routes.googleapis.com/directions/v2:computeRoutes",
    opened.key,
    "routes.distanceMeters,routes.duration,routes.description,routes.polyline.encodedPolyline,routes.travelAdvisory.tollInfo",
    {
      origin,
      destination,
      travelMode: "DRIVE",
      // 出発日時（休日・深夜の割引）は TRAFFIC_AWARE でないと指定できない
      routingPreference: "TRAFFIC_AWARE",
      departureTime: at.toISOString(),
      extraComputations: ["TOLLS"],
      routeModifiers: { tollPasses: ["JP_ETC"] },
      languageCode: "ja",
      regionCode: "JP",
    }
  );
  if (json instanceof Response) return json;
  const route = parseDriveRoute(json);
  return route ? Response.json(route) : fail(404, "車で行ける道が見つかりませんでした。");
}
