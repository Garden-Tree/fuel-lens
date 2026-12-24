/**
 * /drive-cost で使う Google Maps Platform の鍵。2 つそろったときだけページ・API・ナビ・サイトマップに出す。
 * - server: Routes・Places・Geocoding 用。ブラウザに渡さない
 * - browser: 地図の表示（Maps JavaScript API）用。HTML に載るので、Google Cloud でリファラーと API を必ず制限する
 * 開発では、無料のお試し用の鍵（GOOGLE_MAPS_DEMO_KEY）を両方に使う。本番では使えない（規約）。
 */
export type DriveCostEnv = {
  NODE_ENV?: string;
  GOOGLE_MAPS_SERVER_KEY?: string;
  GOOGLE_MAPS_BROWSER_KEY?: string;
  GOOGLE_MAPS_DEMO_KEY?: string;
};
export type DriveCostKeys = { server: string; browser: string };

export function driveCostKeys(env: DriveCostEnv = process.env): DriveCostKeys | null {
  const demo = env.NODE_ENV === "production" ? "" : (env.GOOGLE_MAPS_DEMO_KEY?.trim() ?? "");
  const server = env.GOOGLE_MAPS_SERVER_KEY?.trim() || demo;
  const browser = env.GOOGLE_MAPS_BROWSER_KEY?.trim() || demo;
  return server && browser ? { server, browser } : null;
}
