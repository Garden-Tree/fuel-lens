// 公開ページ共通の「関連ページ」ナビのデータ。リンクを追加するときはここだけ直す。サーバーコンポーネントから使う（環境変数を読む）。
import { driveCostKeys } from "./server/driveCost/keys";

export const PUBLIC_TOOL_LINKS = [
  { href: "/calc", label: "燃費計算" },
  { href: "/gas-cost", label: "ガソリン代計算" },
  { href: "/warikan", label: "ガソリン代の割り勘" },
  { href: "/route-gas-cost", label: "区間別のガソリン代" },
  { href: "/annual-gas-cost", label: "年間ガソリン代" },
  { href: "/fuel-convert", label: "燃費の単位換算" },
  { href: "/expense", label: "経費のガソリン代記録" },
  { href: "/fuelio", label: "Fuelio からの乗り換え" },
] as const;

/**
 * 燃費を記録し続けたい人向けのガイド（/fuel-log・/fuel-log-excel）。
 * PUBLIC_TOOL_LINKS とは分け、/calc と区間ページ（/route-gas-cost/[slug]）のナビには載せない
 * （計算だけしたい人のページなので、/calc は本文から 1 か所だけリンクする）。ガイド 2 枚・/expense・/fuelio・ランディングのフッターに載せる。
 */
export const FUEL_LOG_GUIDE_LINKS = [
  { href: "/fuel-log", label: "燃費記録のつけ方" },
  { href: "/fuel-log-excel", label: "燃費管理をエクセルで" },
] as const;

/** ナビに出すツール。/drive-cost は Google の鍵がそろったビルドでだけ、区間別のガソリン代の前に足す */
export function publicToolLinks(): { href: string; label: string }[] {
  return PUBLIC_TOOL_LINKS.flatMap((link) =>
    link.href === "/route-gas-cost" && driveCostKeys() ? [{ href: "/drive-cost", label: "高速代とガソリン代" }, link] : [link]
  );
}

export function otherToolLinks(currentPath: string) {
  return publicToolLinks().filter((l) => l.href !== currentPath);
}

export function otherGuideLinks(currentPath: string) {
  return FUEL_LOG_GUIDE_LINKS.filter((l) => l.href !== currentPath);
}
