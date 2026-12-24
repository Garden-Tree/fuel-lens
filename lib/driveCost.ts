/**
 * 地図か地名で選んだ 2 地点の、高速代とガソリン代を出すページ（/drive-cost）の純粋ロジック・文言と、API の入出力の型。
 * 料金・距離・地名は Google Maps Platform から取る（lib/server/driveCost）。取った内容は保存しない（規約）。
 */
import type { FaqEntry } from "./calcPage";
import { jsonLdString } from "./jsonLd";
import type { ToolOgImageContent } from "./og/renderToolOgImage";
import { ROUTES, SITE_ORIGIN, gasCostYen, standardTotal, totalFormula } from "./routeGasCostPage";
import { SPLIT_ROUNDING } from "./routeDetailPage";
import { WARIKAN_CALCULATOR_ID, WARIKAN_PATH, buildWarikanQuery } from "./warikanPage";

export const DRIVE_COST_PATH = "/drive-cost";
/** 候補を出し始める文字数（1 文字では候補が広すぎて、API の回数だけ増える） */
export const PLACE_QUERY_MIN = 2;
export const PLACE_QUERY_MAX = 80;
/** NEXCO の公式の料金検索（確認用のリンク） */
export const NEXCO_SEARCH_URL = "https://search.w-nexco.co.jp/";

export type LatLng = { lat: number; lng: number };
export type PlaceSuggestion = { placeId: string; name: string; area: string };
export type PlacesResponse = { places: PlaceSuggestion[] };
export type PlaceLocationResponse = { location: LatLng };
export type PointNameResponse = { name: string; area: string };

/** 選んだ地点。候補から選べば placeId、地図で選べば location を持つ（候補の location は後から入る） */
export type DrivePlace = { name: string; area: string; placeId?: string; location?: LatLng };

/** API に送る地点 */
export type WaypointInput = { placeId: string } | { location: LatLng };

/** 地名が取れるまで・取れなかったときの名前 */
export const PICKED_PLACE_NAME = "地図で選んだ場所";

/** toll は円。null は「有料道路を通るが料金が分からない」、0 は有料道路を通らない */
export type DriveRoute = { km: number; durationMin: number; via: string; toll: number | null; polyline: string };
export type DriveCostErrorResponse = { error: string };

const PLACE_ID = /^[A-Za-z0-9_-]{10,300}$/;
export function isPlaceId(value: unknown): value is string {
  return typeof value === "string" && PLACE_ID.test(value);
}

/** 日本を囲む範囲の座標だけを通す。それ以外・形が違えば null */
export function parseLatLng(value: unknown): LatLng | null {
  if (!value || typeof value !== "object") return null;
  const { lat, lng } = value as Record<string, unknown>;
  if (typeof lat !== "number" || typeof lng !== "number") return null;
  return lat >= 20 && lat <= 46 && lng >= 122 && lng <= 154 ? { lat, lng } : null;
}

export function toWaypoint(place: DrivePlace): WaypointInput | null {
  if (place.placeId) return { placeId: place.placeId };
  return place.location ? { location: place.location } : null;
}

/** `<input type="datetime-local">` の値を日本時間として読む。形が違う・存在しない日時なら null */
export function parseJstDeparture(value: unknown): Date | null {
  if (typeof value !== "string" || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value)) return null;
  const date = new Date(`${value}:00+09:00`);
  return Number.isFinite(date.getTime()) && toJstInput(date) === value ? date : null;
}

/** 日時を日本時間の `datetime-local` の値にする（端末の時間帯に左右されない） */
export function toJstInput(date: Date): string {
  return new Date(date.getTime() + 9 * 60 * 60 * 1000).toISOString().slice(0, 16);
}

/** 出発日時の初期値: 次の正時 */
export function defaultDeparture(now: Date): string {
  const hour = 60 * 60 * 1000;
  return toJstInput(new Date((Math.floor(now.getTime() / hour) + 1) * hour));
}

/**
 * NEXCO の料金が変わる日（深夜割引の見直しと長距離の割引の拡充。2027-02-04 0 時）。
 * 2026-12-23 に確かめた時点で、Google の料金はこの日以降も変更前のまま（2/10 3 時発の東京〜大阪が旧深夜割引の 7,590 円）。
 * Google が新しい料金を返すようになったら、この定数と注意書きを消す。
 */
export const NEW_TOLL_FROM = "2027-02-04";
export function isAfterTollRevision(departure: string): boolean {
  return departure.slice(0, 10) >= NEW_TOLL_FROM;
}

export type DriveCost = { gas: number; toll: number | null; total: number };

/** 合計。往復は行きの 2 倍（帰りの日時は聞かない）。高速代が不明なら合計はガソリン代だけ */
export function driveCost(route: Pick<DriveRoute, "km" | "toll">, efficiency: number, price: number, roundTrip: boolean): DriveCost {
  const gas = gasCostYen(route.km, efficiency, roundTrip, price);
  const toll = route.toll == null ? null : route.toll * (roundTrip ? 2 : 1);
  return { gas, toll, total: gas + (toll ?? 0) };
}

/** 割り勘の計算機へ、距離・燃費・単価・高速代を入れて渡すリンク（地名は渡さない） */
export function driveWarikanLink(route: Pick<DriveRoute, "km" | "toll">, efficiency: number, price: number, roundTrip: boolean): string {
  const { toll } = driveCost(route, efficiency, price, roundTrip);
  const query = buildWarikanQuery({
    distance: String(route.km),
    trip: roundTrip ? "round" : "oneway",
    efficiency: String(efficiency),
    price: String(price),
    toll: toll == null ? "" : String(toll),
    people: "",
    driver: "all",
    rounding: SPLIT_ROUNDING,
  });
  return `${WARIKAN_PATH}?${query}#${WARIKAN_CALCULATOR_ID}`;
}

// ---- 文言・構造化データ・OG 画像 ----

export const DRIVE_COST_PAGE_TITLE = "高速代とガソリン代を地図で計算｜2地点を選ぶだけ | FuelLens";
export const DRIVE_COST_DESCRIPTION =
  "地図で出発地と目的地を選ぶと、高速代（ETC）とガソリン代の合計が出ます。休日割引や深夜割引も出発日時に合わせて反映。自分の車の燃費でも計算でき、往復や割り勘にも使えます。登録不要・無料。";

export const DRIVE_COST_FAQS: FaqEntry[] = [
  {
    q: "軽自動車の高速代も出ますか？",
    a: "出ません。普通車の料金だけを出します。NEXCO の高速道路では、軽自動車の料金は普通車より安くなります。",
  },
  {
    q: "休日割引や深夜割引は入りますか？",
    a: "入ります。出発日時に合わせた料金を出します。往復は行きの2倍で計算するので、帰りの割引が違うと実際の金額とずれます。",
  },
];

export function buildDriveCostJsonLd(): string {
  return jsonLdString({
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebApplication",
        name: "高速代とガソリン代の計算",
        url: `${SITE_ORIGIN}${DRIVE_COST_PATH}`,
        applicationCategory: "UtilitiesApplication",
        operatingSystem: "Web",
        inLanguage: "ja",
        isAccessibleForFree: true,
        description: DRIVE_COST_DESCRIPTION,
        offers: { "@type": "Offer", price: "0", priceCurrency: "JPY" },
      },
      {
        "@type": "FAQPage",
        mainEntity: DRIVE_COST_FAQS.map(({ q, a }) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
      },
    ],
  });
}

export function driveCostOg(): { alt: string; content: ToolOgImageContent } {
  return {
    alt: "高速代とガソリン代を地図で計算 - 出発地と目的地を選ぶだけ（FuelLens）",
    content: {
      title: "高速代とガソリン代の計算",
      subtitle: `地図で2地点を選ぶだけ（例: ${ROUTES[0].name}・普通車・片道）`,
      resultColor: "money",
      formula: totalFormula(standardTotal(ROUTES[0])),
    },
  };
}
