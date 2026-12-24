import type { DistanceMode, RecordSource, VehicleType } from "@/lib/types";

/**
 * Google Analytics 4 に送る行動イベント（docs/operations.md「Google Analytics 4」）。
 *
 * - gtag（components/GoogleAnalytics.tsx が `NEXT_PUBLIC_GA_MEASUREMENT_ID` のあるビルドでだけ用意する）が無ければ何もしない
 * - パラメータは列挙値・真偽値・数値だけ。ユーザー ID・メール・記録の中身・金額・車名・URL のクエリは送らない
 *   （型で縛り、送る直前に sanitizeEventParams でも英小文字の短い識別子以外の文字列を落とす）
 */

/** /app への CTA を置いている公開ページ */
export const CTA_PAGES = ["/", "/calc", "/gas-cost", "/annual-gas-cost", "/fuel-convert", "/expense", "/fuelio", "/fuel-log", "/fuel-log-excel", "/warikan", "/route-gas-cost", "/drive-cost"] as const;
export type CtaPage = (typeof CTA_PAGES)[number];

/**
 * CTA の位置（リンクの `data-ga-cta` 属性の値）。
 * hero = ランディングの最初の画面、bottom = ランディングの最後、header = ヘッダーの「今すぐ始める」、
 * cta_box = ツールページ本文の「アプリを使う」の枠、calc_result = 燃費計算の「この内容で FuelLens に記録する」、
 * calc_next = 燃費計算の結果の下の「次回からは写真 1 枚で自動記録」、
 * guide_top = /fuel-log の冒頭のアプリへのリンク、
 * excel_import = /fuel-log-excel の取り込み手順の「設定の「インポート」を開く」、
 * excel_template = /fuel-log-excel のテンプレート（CSV）のダウンロード、
 * route_warikan = 区間ページ・/drive-cost の結果から割り勘の計算機へのリンク、
 * drive_cost = 区間ページと一覧から /drive-cost へのリンク、
 * route_inline = 区間ページ（/route-gas-cost/[slug]）の車種別の表の下のアプリへの一文リンク
 */
export const CTA_POSITIONS = [
  "hero",
  "bottom",
  "header",
  "cta_box",
  "calc_result",
  "calc_next",
  "guide_top",
  "excel_import",
  "excel_template",
  "route_inline",
  "route_warikan",
  "drive_cost",
] as const;
export type CtaPosition = (typeof CTA_POSITIONS)[number];

/** CTA のリンクに付ける属性名（components/GoogleAnalytics.tsx の 1 か所のクリック listener が拾う） */
export const CTA_ATTRIBUTE = "data-ga-cta";

export type ScanMode = "single" | "pair" | "batch";
export type A2hsAction = "shown" | "install_click" | "dismissed" | "installed";
export type ShareMethod = "native" | "x" | "download";
export type WarikanShareMethod = "native" | "line" | "copy";

/** PR の表示・クリックのパラメータ。解析待ち（車両の種類）か、公開ツールページ（ページ）か */
export type PromoEventParams = { promo_id: string; vehicle_type: VehicleType } | { promo_id: string; page: CtaPage };

/** イベント名とパラメータ。値は列挙値・真偽値・数値だけにする（自由入力の文字列を入れない） */
export type AnalyticsEvents = {
  cta_click: { page: CtaPage; position: CtaPosition };
  /**
   * promo_id は lib/promo/scanWait.ts・lib/promo/toolPage.ts の設定 ID（利用者の入力ではない）。
   * 解析待ちの PR は vehicle_type、公開ツールページの PR は page を付ける
   */
  promo_impression: PromoEventParams;
  promo_click: PromoEventParams;
  /** trial = 未ログインのお試し読み取り */
  scan_start: { mode: ScanMode; logged_in: boolean; trial: boolean };
  /** record_source = 記録の入口（`source` は GA4 の参照元と重なるので使わない）。is_first = 保存前の記録が 0 件だった。distance_mode は取り込み・復元（複数車両）では mixed */
  record_saved: { record_source: RecordSource; is_first: boolean; distance_mode: DistanceMode | "mixed" };
  sign_up_prompt_click: { prompt: "trial_exhausted" };
  a2hs_prompt: { action: A2hsAction };
  share_card: { method: ShareMethod };
  /** /warikan の結果の共有（native = Web Share API、line = LINE で送る、copy = リンクをコピー）。金額や URL は送らない */
  warikan_share: { method: WarikanShareMethod };
  /** /drive-cost で経路が出た。toll = 高速代が出た（yes）・有料道路なし（none）・取れなかった（unknown）。地名・座標・金額は送らない */
  drive_cost_calculate: { toll: "yes" | "none" | "unknown"; picked_on_map: boolean };
};

export type AnalyticsEventName = keyof AnalyticsEvents;
type ParamValue = string | number | boolean;

type Gtag = (...args: unknown[]) => void;

declare global {
  interface Window {
    gtag?: Gtag;
    dataLayer?: unknown[];
  }
}

/** 列挙値として送ってよい文字列（英小文字・数字・_ - / だけの 40 文字以内）。メール・日本語・URL のクエリは通らない */
const ENUM_LIKE = /^[a-z0-9_/-]{1,40}$/;

/**
 * GA4 が流入元（参照元・メディア・キャンペーン）として読むパラメータ名。イベントに付けるとセッションの参照元が
 * その値に置き換わる（2026-12 に record_saved の source で起きた）ので、送る直前に落とす
 */
export const RESERVED_TRAFFIC_PARAMS: readonly string[] = ["source", "medium", "campaign", "campaign_id", "term", "content"];

/** 送る直前の最終チェック。流入元と重なる名前・列挙値らしくない文字列・有限でない数値・それ以外の型は落とす */
export function sanitizeEventParams(params: Record<string, unknown>): Record<string, ParamValue> {
  const out: Record<string, ParamValue> = {};
  for (const [key, value] of Object.entries(params)) {
    if (RESERVED_TRAFFIC_PARAMS.includes(key)) continue;
    if (typeof value === "boolean") out[key] = value;
    else if (typeof value === "number" && Number.isFinite(value)) out[key] = value;
    else if (typeof value === "string" && ENUM_LIKE.test(value)) out[key] = value;
  }
  return out;
}

function getGtag(): Gtag | null {
  if (typeof window === "undefined") return null;
  return typeof window.gtag === "function" ? window.gtag : null;
}

/** GA4 にイベントを送る。gtag が無い（GA 無効のビルド・読み込み前の SSR）なら何もしない。失敗しても投げない */
export function trackEvent<N extends AnalyticsEventName>(name: N, params: AnalyticsEvents[N]): void {
  const gtag = getGtag();
  if (!gtag) return;
  try {
    gtag("event", name, sanitizeEventParams(params));
  } catch (err) {
    console.error("アクセス解析のイベントを送れませんでした", err);
  }
}

/** 区間ページ（/route-gas-cost/[slug]）は区間ごとに分けず /route-gas-cost にまとめる（page は列挙値だけにする） */
const ROUTE_DETAIL_PREFIX = "/route-gas-cost/";

/** クリックされた CTA の page / position。公開ページの既知の位置でなければ null（送らない） */
export function ctaClickParamsOf(pathname: string, position: string | null | undefined): AnalyticsEvents["cta_click"] | null {
  const path = pathname.startsWith(ROUTE_DETAIL_PREFIX) ? "/route-gas-cost" : pathname;
  const page = (CTA_PAGES as readonly string[]).includes(path) ? (path as CtaPage) : null;
  const pos = position && (CTA_POSITIONS as readonly string[]).includes(position) ? (position as CtaPosition) : null;
  return page && pos ? { page, position: pos } : null;
}
