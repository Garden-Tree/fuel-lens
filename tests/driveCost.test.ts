import { afterEach, describe, expect, it, vi } from "vitest";
import sitemap from "@/app/sitemap";
import {
  DRIVE_COST_PATH,
  buildDriveCostJsonLd,
  defaultDeparture,
  driveCost,
  driveWarikanLink,
  isAfterTollRevision,
  isPlaceId,
  parseJstDeparture,
  parseLatLng,
} from "@/lib/driveCost";
import { otherToolLinks, publicToolLinks } from "@/lib/publicNav";
import { handlePlace, handlePlaces, handlePoint, handleRoute, parseDriveRoute, parsePointName, type DriveCostDeps } from "@/lib/server/driveCost/handler";
import { driveCostKeys } from "@/lib/server/driveCost/keys";
import { DAILY_LIMITS, IP_PER_MINUTE, IP_ROUTES_PER_DAY, createDriveCostLimiters } from "@/lib/server/driveCost/limits";
import { parseWarikanQuery } from "@/lib/warikanPage";

const A = "ChIJu2cU7vuLGGART-M-fm6LD0E";
const B = "ChIJiYvXlOd2A2ARYxYm-Esg94E";
const NOW = Date.parse("2026-12-23T00:00:00Z");
const NAGOYA = { lat: 35.17, lng: 136.88 };

function setup(respond: () => Response = () => Response.json({}), keys: DriveCostDeps["keys"] = { server: "server-key", browser: "browser-key" }) {
  const fetchMock = vi.fn<typeof fetch>(async () => respond());
  const deps: DriveCostDeps = { keys, limiters: createDriveCostLimiters({}, { now: () => NOW }), fetch: fetchMock, now: () => NOW, log: vi.fn() };
  return { deps, fetchMock, sent: () => JSON.parse(fetchMock.mock.calls[0][1]!.body as string), url: () => String(fetchMock.mock.calls[0][0]) };
}
const post = (body: unknown, headers: Record<string, string> = {}) =>
  new Request("http://localhost:3000/api/drive-cost/route", {
    method: "POST",
    headers: { host: "localhost:3000", "x-forwarded-for": "203.0.113.1", ...headers },
    body: JSON.stringify(body),
  });
const trip = { origin: { placeId: A }, destination: { location: NAGOYA }, departure: "2027-01-23T10:20" };
const okRoute = () => Response.json({ routes: [{ distanceMeters: 1000, duration: "60s" }] });

describe("driveCost", () => {
  it("往復はガソリン代も高速代も 2 倍にする", () => {
    expect(driveCost({ km: 130, toll: 3000 }, 13, 170, false)).toEqual({ gas: 1700, toll: 3000, total: 4700 });
    expect(driveCost({ km: 130, toll: 3000 }, 13, 170, true)).toEqual({ gas: 3400, toll: 6000, total: 9400 });
  });

  it("高速代が不明なら 0 円にせず null のまま返す", () => {
    expect(driveCost({ km: 130, toll: null }, 13, 170, true)).toEqual({ gas: 3400, toll: null, total: 3400 });
  });

  it("割り勘のリンクは割り勘ページで読める", () => {
    const query = driveWarikanLink({ km: 348.1, toll: 6750 }, 13, 173.5, true).split("?")[1].split("#")[0];
    expect(parseWarikanQuery(query)).toMatchObject({ distance: "348.1", trip: "round", efficiency: "13", price: "173.5", toll: "13500" });
  });

  it("出発日時を日本時間で読み、存在しない日時は受け付けない", () => {
    expect(parseJstDeparture("2027-01-23T10:20")?.toISOString()).toBe("2027-01-23T01:20:00.000Z");
    expect(parseJstDeparture("2027-02-30T10:20")).toBeNull();
    expect(parseJstDeparture("2027-01-23")).toBeNull();
    expect(defaultDeparture(new Date("2026-12-23T15:10:00Z"))).toBe("2026-12-24T01:00");
  });

  it("料金が変わる 2027-02-04 から注意を出す", () => {
    expect(isAfterTollRevision("2027-02-03T23:59")).toBe(false);
    expect(isAfterTollRevision("2027-02-04T00:00")).toBe(true);
  });

  it("place ID の形と、日本の範囲の座標だけを通す", () => {
    expect(isPlaceId(A)).toBe(true);
    expect(isPlaceId("東京インターチェンジ")).toBe(false);
    expect(parseLatLng(NAGOYA)).toEqual(NAGOYA);
    for (const bad of [null, { lat: 37.4, lng: -122 }, { lat: "35", lng: 136 }, { lat: Number.NaN, lng: 136 }]) expect(parseLatLng(bad)).toBeNull();
  });

  it("構造化データは JSON として読める", () => {
    expect(JSON.parse(buildDriveCostJsonLd())["@graph"]).toHaveLength(2);
  });
});

describe("Google の応答の読み取り", () => {
  const route = { distanceMeters: 348063, duration: "18287s", description: "東名高速道路 と 第二東海自動車道", polyline: { encodedPolyline: "abc" } };

  it("距離・時間・道路名・料金・線を読む", () => {
    const tollInfo = { estimatedPrice: [{ currencyCode: "JPY", units: "6750" }] };
    expect(parseDriveRoute({ routes: [{ ...route, travelAdvisory: { tollInfo } }] })).toEqual({
      km: 348.1,
      durationMin: 305,
      via: "東名高速道路・新東名高速道路",
      toll: 6750,
      polyline: "abc",
    });
  });

  it("有料道路なしは 0、料金が分からなければ null", () => {
    expect(parseDriveRoute({ routes: [route] })?.toll).toBe(0);
    expect(parseDriveRoute({ routes: [{ ...route, travelAdvisory: { tollInfo: {} } }] })?.toll).toBeNull();
    expect(parseDriveRoute({})).toBeNull();
  });

  it("地点の住所から市区町村と町名を作り、市区町村が無ければ null", () => {
    const c = (longText: string, ...types: string[]) => ({ longText, types });
    const addressComponents = [
      c("名駅", "political", "sublocality", "sublocality_level_2"),
      c("中村区", "political", "sublocality", "sublocality_level_1"),
      c("名古屋市", "locality", "political"),
      c("愛知県", "administrative_area_level_1", "political"),
    ];
    expect(parsePointName({ results: [{ addressComponents: [c("8Q6X", "plus_code")] }, { addressComponents }] })).toEqual({ name: "名古屋市中村区名駅", area: "愛知県" });
    expect(parsePointName({ results: [] })).toBeNull();
  });
});

describe("/api/drive-cost/*", () => {
  it("鍵が無ければ 404 で、Google を呼ばない", async () => {
    const { deps, fetchMock } = setup(undefined, null);
    for (const [handle, body] of [[handleRoute, trip], [handlePlaces, { query: "東京駅" }], [handlePlace, { placeId: A }], [handlePoint, { location: NAGOYA }]] as const) {
      expect((await handle(post(body), deps)).status).toBe(404);
    }
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("他サイト・過去の日時・同じ場所・選んでいない地点・国外を断る", async () => {
    const { deps, fetchMock } = setup();
    expect((await handleRoute(post(trip, { origin: "https://example.com" }), deps)).status).toBe(403);
    for (const bad of [{ departure: "2026-12-23T08:59" }, { destination: { placeId: A } }, { origin: "東京駅" }, { destination: { location: { lat: 37, lng: -122 } } }]) {
      expect((await handleRoute(post({ ...trip, ...bad }), deps)).status).toBe(400);
    }
    expect((await handlePoint(post({ location: { lat: 0, lng: 0 } }), deps)).status).toBe(400);
    expect((await handlePlace(post({ placeId: "../x" }), deps)).status).toBe(400);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("候補の地点と地図の地点を混ぜ、出発日時と ETC を付けて経路を聞く", async () => {
    const { deps, sent } = setup(okRoute);
    expect(await (await handleRoute(post(trip), deps)).json()).toMatchObject({ km: 1, durationMin: 1, toll: 0 });
    expect(sent()).toMatchObject({
      origin: { placeId: A },
      destination: { location: { latLng: { latitude: 35.17, longitude: 136.88 } } },
      departureTime: "2027-01-23T01:20:00.000Z",
      routingPreference: "TRAFFIC_AWARE",
      extraComputations: ["TOLLS"],
      routeModifiers: { tollPasses: ["JP_ETC"] },
    });
  });

  it("候補の検索と座標の取得に、同じ検索の ID を付ける", async () => {
    const structuredFormat = { mainText: { text: "東京駅" }, secondaryText: { text: "東京都千代田区" } };
    const list = setup(() => Response.json({ suggestions: [{ placePrediction: { placeId: A, structuredFormat } }, { queryPrediction: {} }] }));
    expect(await (await handlePlaces(post({ query: " 東京駅 ", session: "session-1234" }), list.deps)).json()).toEqual({
      places: [{ placeId: A, name: "東京駅", area: "東京都千代田区" }],
    });
    expect(list.sent()).toMatchObject({ input: "東京駅", sessionToken: "session-1234" });

    const one = setup(() => Response.json({ location: { latitude: 35.68, longitude: 139.76 } }));
    expect(await (await handlePlace(post({ placeId: B, session: "session-1234" }), one.deps)).json()).toEqual({ location: { lat: 35.68, lng: 139.76 } });
    expect(one.url()).toBe(`https://places.googleapis.com/v1/places/${B}?languageCode=ja&sessionToken=session-1234`);
  });

  it("Google のエラーの本文は画面にもログにも出さない", async () => {
    const { deps } = setup(() => Response.json({ error: { message: "secret detail", status: "PERMISSION_DENIED" } }, { status: 403 }));
    const res = await handleRoute(post(trip), deps);
    expect(res.status).toBe(502);
    expect(JSON.stringify([await res.json(), vi.mocked(deps.log).mock.calls])).not.toContain("secret");
  });
});

describe("回数の上限", () => {
  it("経路は IP ごとに 1 日の上限で止まり、別の IP は使える", async () => {
    const { deps, fetchMock } = setup(okRoute);
    for (let i = 0; i < IP_ROUTES_PER_DAY; i++) expect((await handleRoute(post(trip), deps)).status).toBe(200);
    const res = await handleRoute(post(trip), deps);
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("Retry-After"))).toBeGreaterThan(0);
    expect(fetchMock).toHaveBeenCalledTimes(IP_ROUTES_PER_DAY);
    expect((await handleRoute(post(trip, { "x-forwarded-for": "203.0.113.2" }), deps)).status).toBe(200);
  });

  it("IP を変えても、サイト全体の 1 日の上限で止まる", async () => {
    const { deps, fetchMock } = setup(okRoute);
    let last = 200;
    for (let i = 0; i <= DAILY_LIMITS.route; i++) last = (await handleRoute(post(trip, { "x-forwarded-for": `198.51.100.${i}` }), deps)).status;
    expect(last).toBe(429);
    expect(fetchMock).toHaveBeenCalledTimes(DAILY_LIMITS.route);
  });

  it("1 分間の連打を止める", async () => {
    const { deps } = setup();
    for (let i = 0; i < IP_PER_MINUTE; i++) await handlePlaces(post({ query: "東京駅" }), deps);
    expect((await handlePlaces(post({ query: "東京駅" }), deps)).status).toBe(429);
  });

  it("1 日の上限は、31 日続いても Google の無料枠に収まる", () => {
    expect(DAILY_LIMITS.route * 31).toBeLessThanOrEqual(5000);
    for (const api of ["places", "place", "point"] as const) expect(DAILY_LIMITS[api] * 31).toBeLessThanOrEqual(10_000);
  });
});

describe("公開の切り替え", () => {
  afterEach(() => vi.unstubAllEnvs());

  it("お試しの鍵は本番では使わず、2 つそろったときだけ有効になる", () => {
    expect(driveCostKeys({ GOOGLE_MAPS_DEMO_KEY: "demo" })).toEqual({ server: "demo", browser: "demo" });
    expect(driveCostKeys({ NODE_ENV: "production", GOOGLE_MAPS_DEMO_KEY: "demo" })).toBeNull();
    expect(driveCostKeys({ NODE_ENV: "production", GOOGLE_MAPS_SERVER_KEY: "s" })).toBeNull();
    expect(driveCostKeys({ NODE_ENV: "production", GOOGLE_MAPS_SERVER_KEY: "s", GOOGLE_MAPS_BROWSER_KEY: "b" })).toEqual({ server: "s", browser: "b" });
  });

  it("鍵があるときだけナビとサイトマップに出る", () => {
    const listed = () => [publicToolLinks().some((l) => l.href === DRIVE_COST_PATH), sitemap().some((e) => e.url.endsWith(DRIVE_COST_PATH))];
    for (const name of ["GOOGLE_MAPS_SERVER_KEY", "GOOGLE_MAPS_BROWSER_KEY", "GOOGLE_MAPS_DEMO_KEY"]) vi.stubEnv(name, "");
    expect(listed()).toEqual([false, false]);
    vi.stubEnv("GOOGLE_MAPS_SERVER_KEY", "s");
    vi.stubEnv("GOOGLE_MAPS_BROWSER_KEY", "b");
    expect(listed()).toEqual([true, true]);
    expect(otherToolLinks(DRIVE_COST_PATH).some((l) => l.href === DRIVE_COST_PATH)).toBe(false);
  });
});
