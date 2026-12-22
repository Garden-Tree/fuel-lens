/**
 * 区間ごとのページ（/route-gas-cost/[slug]）の純粋なロジック: 車種別のガソリン代と高速代の合計、人数で割った額、
 * いちばん安い時間帯の一文（routeCheapestNote）と FAQ（routeFaqs）、
 * 割り勘の計算機へのリンク、近くの区間、メタデータ、構造化データ、OG 画像。
 * 区間のデータ・丸め・単価は routeGasCostPage.ts（→ gasCostPage.ts の computeGasCost）に任せ、ここでは複製しない。
 */

import type { FaqEntry } from "./calcPage";
import type { ToolOgImageContent } from "./og/renderToolOgImage";
import { CAR_TYPE_EFFICIENCIES, formatPrice } from "./gasCostPage";
import { NATIONAL_GAS_PRICE } from "./nationalGasPrice";
import { WARIKAN_CALCULATOR_ID, WARIKAN_PATH, buildWarikanQuery, computeWarikan, type WarikanInput } from "./warikanPage";
import {
  ROUTES,
  ROUTE_GAS_COST_CANONICAL_URL,
  ROUTE_PRICE,
  SITE_ORIGIN,
  STANDARD_EFFICIENCY,
  displayKm,
  gasCostYen,
  routeFromTo,
  routePath,
  routeTotal,
  standardTotal,
  totalFormula,
  yen,
  yenRough,
  type RouteEntry,
  type RouteToll,
  type RouteTotal,
} from "./routeGasCostPage";
import { jsonLdString } from "./jsonLd";

export function findRoute(slug: string): RouteEntry | undefined {
  return ROUTES.find((r) => r.id === slug);
}

/** generateStaticParams の値（全区間） */
export function routeStaticParams(): { slug: string }[] {
  return ROUTES.map((r) => ({ slug: r.id }));
}

export function routeCanonicalUrl(route: RouteEntry): string {
  return `${SITE_ORIGIN}${routePath(route)}`;
}

/** タイトルの長さの上限（` | FuelLens` を除く）。tests/serpSnippet.test.ts と同じ、モバイルの検索結果で切れない長さ */
export const ROUTE_TITLE_MAX = 32;

/**
 * タイトル。モバイルの検索結果で切れない長さ（` | FuelLens` を除いて 32 字以内）に、区間名と片道の金額を先に出す。
 * 「〇〇 高速代」で検索した人にも高速代がいくらか分かるよう、合計ではなく高速代（ETC・普通車）とガソリン代を分けて出す。
 * 金額は片道・普通車（片道であることは説明文の先頭で示す）。上限を超える区間は「約」を削る。高速代が未確認ならガソリン代だけ
 */
export function routePageTitle(route: RouteEntry): string {
  const t = standardTotal(route);
  if (route.toll == null) return `${route.name}の車のガソリン代は片道約${yenRough(t.gasOneWay)}円 | FuelLens`;
  const toll = yenRough(route.toll.standard);
  const gas = yenRough(t.gasOneWay);
  const candidates = [
    `${route.name}の高速代約${toll}円・ガソリン代約${gas}円`,
    `${route.name}の高速代${toll}円・ガソリン代${gas}円`,
  ];
  const title = candidates.find((c) => c.length <= ROUTE_TITLE_MAX) ?? candidates[candidates.length - 1];
  return `${title} | FuelLens`;
}

/**
 * 見出し（H1・OG 画像・構造化データの名前）。Google が検索結果のタイトルを見出しで置き換えないよう、
 * タイトル（routePageTitle）と同じ語順（高速代 → ガソリン代）にそろえる。高速代が未確認ならガソリン代だけ
 */
export function routeHeading(route: RouteEntry, reverse = false): string {
  const name = reverse ? routeFromTo(route, true) : route.name;
  return route.toll == null ? `${name}の車のガソリン代` : `${name}の高速代とガソリン代`;
}

/**
 * 説明文。逆方向（「大阪から東京 車 ガソリン代」）で検索した人にも自分の区間だと分かるよう、先頭に両方向を「AからB」の形で並べ、
 * モバイルで切れる前（先頭 70 字以内）に片道・往復の金額を出す
 */
export function routePageDescription(route: RouteEntry): string {
  const km = displayKm(route.sourceKm);
  const t = standardTotal(route);
  const both = `${routeFromTo(route)}・${routeFromTo(route, true)}（約${km}km）`;
  if (t.totalOneWay == null || t.totalRoundTrip == null) {
    return `${both}は、普通車でガソリン代が片道約${yenRough(t.gasOneWay)}円・往復約${yenRough(t.gasRoundTrip)}円。どちら向きも同じ金額です。車種別の目安も。`;
  }
  return `${both}は、普通車でガソリン代と高速代の合計が片道約${yenRough(t.totalOneWay)}円・往復約${yenRough(t.totalRoundTrip)}円。どちら向きも同じ金額です（高速代はETC）。車種別・人数で割った額も。`;
}

export type RouteCarRow = {
  id: string;
  label: string;
  efficiency: number;
  /** この車種の高速代の区分 */
  tollClass: "軽自動車等" | "普通車";
  total: RouteTotal;
};

/** 車種別（CAR_TYPE_EFFICIENCIES の順）のガソリン代と合計。軽自動車は軽自動車等の料金、ほかは普通車の料金 */
export function routeCarRows(route: RouteEntry): RouteCarRow[] {
  return CAR_TYPE_EFFICIENCIES.map(({ id, label, efficiency }) => {
    const isKei = id === "kei";
    const toll = route.toll ? (isKei ? route.toll.kei : route.toll.standard) : null;
    return { id, label, efficiency, tollClass: isKei ? "軽自動車等" : "普通車", total: routeTotal(route, efficiency, toll) };
  });
}

/**
 * 車種別の表の下に置くアプリ（/app）への一文リンク（data-ga-cta="route_inline"）。
 * ページ下の RouteCta と同じ言い回しにしない
 */
export const ROUTE_INLINE_APP_LINK = {
  href: "/app",
  link: "写真 1 枚で自分の車の燃費を記録する（無料）",
} as const;

/** 人数で割る例の人数 */
export const SPLIT_PEOPLE = [2, 3, 4] as const;
/** 1 人あたりの切り上げの単位（割り勘の計算機の既定と同じ） */
export const SPLIT_ROUNDING = 100;
export const SPLIT_ROUNDING_NOTE = `${SPLIT_ROUNDING}円単位で切り上げ`;

/**
 * 普通車・往復の割り勘の入力（高速代は往復分）。割り勘の計算機と同じ computeWarikan で計算し、同じ値をリンクに載せる。
 * oneWayToll は片道の高速代（省略時は平日昼間の普通車の ETC 料金。休日の 1 人あたりでは休日の料金を渡す）
 */
export function routeWarikanInput(route: RouteEntry, people: number, oneWayToll: number | null = route.toll?.standard ?? null): WarikanInput {
  return {
    distance: String(displayKm(route.sourceKm)),
    trip: "round",
    efficiency: String(STANDARD_EFFICIENCY),
    price: String(ROUTE_PRICE),
    toll: oneWayToll != null ? String(oneWayToll * 2) : "",
    people: String(people),
    driver: "all",
    rounding: SPLIT_ROUNDING,
  };
}

/** 普通車・往復で 2〜4 人で割ったときの 1 人あたり（円） */
export function routeSplits(route: RouteEntry): { people: number; perPerson: number }[] {
  return SPLIT_PEOPLE.map((people) => ({ people, perPerson: computeWarikan(routeWarikanInput(route, people)).perPerson ?? 0 }));
}

/** 割り勘の計算機へのリンク（普通車・往復・4 人の値を入れた状態） */
/** 区間ページから割り勘の計算機へのリンクの文言。リンク先の主な検索語（ガソリン代の割り勘）をそのまま入れる */
export const ROUTE_WARIKAN_LINK_TEXT = "人数を変えてガソリン代の割り勘を計算する";

export function routeWarikanLink(route: RouteEntry, people: number = 4): string {
  return `${WARIKAN_PATH}?${buildWarikanQuery(routeWarikanInput(route, people))}#${WARIKAN_CALCULATOR_ID}`;
}

/** 所要時間（分）の表示（54分 / 4時間41分 / 3時間） */
export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  if (h === 0) return `${m}分`;
  return m === 0 ? `${h}時間` : `${h}時間${m}分`;
}

/** 片道で使うガソリンの量（L、小数 1 桁）。表と同じ 5 km 単位の距離で計算する */
export function oneWayLiters(route: RouteEntry, efficiency: number): number {
  return Math.round((displayKm(route.sourceKm) / efficiency) * 10) / 10;
}

export type RouteTollComparisonRow = { label: string; toll: RouteToll };

/**
 * 高速代の比較表（平日昼間・休日・深夜の ETC 料金）。確認できた行だけ。平日昼間の料金が無ければ空。
 * ETC なしの通常料金は FAQ（routeFaqs）で答えるので、表には入れない
 */
export function routeTollComparison(route: RouteEntry): RouteTollComparisonRow[] {
  if (!route.toll) return [];
  const rows: (RouteTollComparisonRow | null)[] = [
    { label: "平日昼間", toll: route.toll },
    route.holidayToll ? { label: "休日", toll: route.holidayToll } : null,
    route.nightToll ? { label: "深夜", toll: route.nightToll } : null,
  ];
  return rows.filter((r): r is RouteTollComparisonRow => r !== null);
}

/** 高速代のグラフの下に添える一文。区間ごとに、いちばん安い時間帯と平日昼間との差を書く。比べる料金が無ければ null */
export function routeCheapestNote(route: RouteEntry): string | null {
  const [day, ...others] = routeTollComparison(route);
  if (!day || others.length === 0) return null;
  const min = Math.min(...others.map((r) => r.toll.standard));
  const diff = day.toll.standard - min;
  if (diff <= 0) return "割引のある時間帯はありません。";
  const names = others.filter((r) => r.toll.standard === min).map((r) => r.label);
  return `いちばん安いのは${names.join("と")}で、平日昼間より片道${yen(diff)}円下がります。`;
}

/** 区間ページの FAQ（本文で答えていないことだけ。ETC なしの料金と、ハイオク車のガソリン代） */
export function routeFaqs(route: RouteEntry): FaqEntry[] {
  const faqs: FaqEntry[] = [];
  if (route.toll && route.cashToll) {
    const diff = route.cashToll.standard - route.toll.standard;
    faqs.push({
      q: `ETC カードが無いと${route.name}の高速代はいくら？`,
      a:
        `現金などの通常料金は、普通車${yen(route.cashToll.standard)}円、軽自動車${yen(route.cashToll.kei)}円です。` +
        (diff > 0 ? `普通車は平日昼間の ETC より${yen(diff)}円高くなります。` : "平日昼間の ETC と同じ料金です。"),
    });
  }
  const km = displayKm(route.sourceKm);
  const regular = gasCostYen(km, STANDARD_EFFICIENCY, false);
  const highOctane = gasCostYen(km, STANDARD_EFFICIENCY, false, NATIONAL_GAS_PRICE.highOctane);
  const highOctaneRound = gasCostYen(km, STANDARD_EFFICIENCY, true, NATIONAL_GAS_PRICE.highOctane);
  faqs.push({
    q: `ハイオク車だと${route.name}のガソリン代はいくら？`,
    a: `燃費${STANDARD_EFFICIENCY}km/L の車なら片道${yen(highOctane)}円、往復${yen(highOctaneRound)}円です（${formatPrice(NATIONAL_GAS_PRICE.highOctane)}円/L）。レギュラーより片道${yen(highOctane - regular)}円高くなります。`,
  });
  return faqs;
}

/**
 * 近くの区間（同じ都市を含む区間を優先し、足りなければ一覧の前後で埋める）。最大 3 件。
 * どちらも一覧で近い順に選ぶので、同じ都市から出る行楽地の区間（一覧でまとめて並べている）どうしがつながる
 */
export function neighborRoutes(route: RouteEntry, max = 3): RouteEntry[] {
  const cities = new Set(route.name.split("〜"));
  const index = ROUTES.findIndex((r) => r.id === route.id);
  const nearby = ROUTES.filter((r) => r.id !== route.id).sort(
    (a, b) => Math.abs(ROUTES.indexOf(a) - index) - Math.abs(ROUTES.indexOf(b) - index)
  );
  const sharing = nearby.filter((r) => r.name.split("〜").some((c) => cities.has(c)));
  const result: RouteEntry[] = [];
  for (const r of [...sharing, ...nearby]) {
    if (result.length >= max) break;
    if (!result.includes(r)) result.push(r);
  }
  return result;
}

/** OG / Twitter 画像（普通車・片道のガソリン代 + 高速代） */
export function routeDetailOg(route: RouteEntry): { alt: string; content: ToolOgImageContent } {
  return {
    alt: `${routeHeading(route)} - 普通車・片道の目安（FuelLens）`,
    content: {
      title: routeHeading(route),
      subtitle: route.toll ? "普通車・片道のガソリン代＋高速代（ETC）" : "普通車・片道のガソリン代",
      resultColor: "money",
      formula: totalFormula(standardTotal(route)),
    },
  };
}

/** 構造化データ（WebPage + BreadcrumbList + FAQPage）。固定のデータだけから作り、`<` をエスケープする */
export function buildRouteDetailJsonLd(route: RouteEntry): string {
  const url = routeCanonicalUrl(route);
  const data = {
    "@context": "https://schema.org",
    "@graph": [
      {
        "@type": "WebPage",
        name: `${routeHeading(route)}の目安`,
        alternateName: `${routeHeading(route, true)}の目安`,
        url,
        inLanguage: "ja",
        description: routePageDescription(route),
      },
      {
        "@type": "BreadcrumbList",
        itemListElement: [
          { "@type": "ListItem", position: 1, name: "FuelLens", item: `${SITE_ORIGIN}/` },
          { "@type": "ListItem", position: 2, name: "主要区間のガソリン代と高速代", item: ROUTE_GAS_COST_CANONICAL_URL },
          { "@type": "ListItem", position: 3, name: route.name, item: url },
        ],
      },
      {
        "@type": "FAQPage",
        mainEntity: routeFaqs(route).map(({ q, a }) => ({
          "@type": "Question",
          name: q,
          acceptedAnswer: { "@type": "Answer", text: a },
        })),
      },
    ],
  };
  return jsonLdString(data);
}
