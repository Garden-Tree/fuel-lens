import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { CarFront, User } from "lucide-react";
import { otherToolLinks } from "@/lib/publicNav";
import { PublicPageHeader } from "@/components/LegalPage";
import { ANNUAL_GAS_COST_PATH } from "@/lib/annualGasCostPage";
import { NATIONAL_GAS_PRICE } from "@/lib/nationalGasPrice";
import {
  ROUTES,
  ROUTE_DISTANCE_SOURCE,
  ROUTE_GAS_COST_PATH,
  STANDARD_EFFICIENCY,
  displayKm,
  reverseRouteName,
  routeGasCostLink,
  routePath,
  routePriceLabel,
  standardTotal,
  yen,
} from "@/lib/routeGasCostPage";
import {
  ROUTE_INLINE_APP_LINK,
  SPLIT_ROUNDING_NOTE,
  buildRouteDetailJsonLd,
  findRoute,
  formatDuration,
  neighborRoutes,
  oneWayLiters,
  routeCarRows,
  routeCheapestNote,
  routeFaqs,
  routePageDescription,
  ROUTE_WARIKAN_LINK_TEXT,
  routeHeading,
  routePageTitle,
  routeSplits,
  routeStaticParams,
  routeTollComparison,
  routeWarikanLink,
} from "@/lib/routeDetailPage";
import RouteCta from "../_components/RouteCta";
import CostBar, { Dot } from "../_components/CostBar";
import DriveCostLink from "../_components/DriveCostLink";
import ToolPagePromoCard from "@/components/ToolPagePromoCard";
import { promoWithDestination, routePagePromo } from "@/lib/promo/toolPage";

// 区間ごとのガソリン代・高速代のページ（「大阪から東京 車 ガソリン代」などの検索からの入口）。ROUTES から静的に生成する。

type Props = { params: Promise<{ slug: string }> };

export const dynamicParams = false;

export function generateStaticParams() {
  return routeStaticParams();
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const route = findRoute((await params).slug);
  if (!route) return {};
  const title = routePageTitle(route);
  const description = routePageDescription(route);
  const path = routePath(route);
  return {
    title: { absolute: title },
    description,
    alternates: { canonical: path },
    openGraph: { title, description, url: path, type: "website", locale: "ja_JP", siteName: "FuelLens" },
    twitter: { card: "summary_large_image", title, description },
  };
}

const LINK = "text-accent underline underline-offset-2 hover:no-underline";

/** 高速代のグラフのラベルに添える条件 */
const TOLL_CONDITIONS: Record<string, string> = { 休日: "（割引の除外日を除く）", 深夜: "（0 時出発）" };

export default async function RouteDetailPage({ params }: Props) {
  const route = findRoute((await params).slug);
  if (!route) notFound();
  const km = displayKm(route.sourceKm);
  const total = standardTotal(route);
  const carRows = routeCarRows(route);
  const splits = routeSplits(route);
  const neighbors = neighborRoutes(route);
  // 高速代の下に 1 回だけ出す提携先（宿の予約サイト）
  const promo = promoWithDestination(routePagePromo(route.kind), route.name);
  const tollRows = routeTollComparison(route);
  const maxToll = Math.max(...tollRows.map((r) => r.toll.standard));
  const cheapestToll = Math.min(...tollRows.map((r) => r.toll.standard));
  const cheapestNote = routeCheapestNote(route);
  const maxCar = Math.max(...carRows.map((r) => r.total.totalOneWay ?? r.total.gasOneWay));
  const faqs = routeFaqs(route);

  return (
    <div className="min-h-screen bg-ground font-sans text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildRouteDetailJsonLd(route) }} />
      <PublicPageHeader />
      <main className="mx-auto max-w-[720px] px-4 pb-16 pt-8">
        <p className="text-xs text-sub">
          <Link href={ROUTE_GAS_COST_PATH} className={LINK}>
            主要区間のガソリン代と高速代
          </Link>
          {" › "}
          {route.name}
        </p>
        <h1 className="mt-2 text-2xl font-bold">
          {routeHeading(route)}
          <span className="mt-1 block text-base font-medium text-sub">（{reverseRouteName(route)}も同じ金額）</span>
        </h1>
        <section aria-label="普通車の金額" className="mt-5 rounded-hero border border-line bg-surface p-4">
          <dl className="grid grid-cols-2 gap-3 text-center">
            {[
              { label: "片道", value: total.totalOneWay ?? total.gasOneWay },
              { label: "往復", value: total.totalRoundTrip ?? total.gasRoundTrip },
            ].map(({ label, value }) => (
              <div key={label}>
                <dt className="text-xs text-sub">普通車・{label}</dt>
                <dd className="text-ink">
                  <span className="num text-[26px] font-bold leading-9">{yen(value)}</span> 円
                </dd>
              </div>
            ))}
          </dl>
          <CostBar gas={total.gasOneWay} toll={route.toll?.standard ?? null} max={total.totalOneWay ?? total.gasOneWay} className="mt-3 h-4" />
          <div className="mt-2 flex flex-wrap justify-between gap-x-4 text-[13px] text-sub">
            {route.toll ? (
              <span>
                <Dot className="bg-accent" />
                高速代 <span className="num text-ink">{yen(route.toll.standard)}</span> 円
              </span>
            ) : (
              <span>高速代は未確認</span>
            )}
            <span>
              <Dot className="bg-money" />
              ガソリン代 <span className="num text-ink">{yen(total.gasOneWay)}</span> 円
            </span>
          </div>

          <div className="mt-5 flex items-center gap-2 text-[13px] font-bold text-ink">
            <span>{route.from}</span>
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-accent" />
            <span aria-hidden="true" className="h-0.5 flex-1 bg-accent/50" />
            <CarFront className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
            <span aria-hidden="true" className="h-0.5 flex-1 bg-accent/50" />
            <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
            <span>{route.to}</span>
          </div>
          <p className="mt-1 text-center text-xs text-sub">
            約<span className="num">{km}</span>km
            {route.durationMin != null && `・${formatDuration(route.durationMin)}（渋滞なし）`}・ガソリン約
            <span className="num">{oneWayLiters(route, STANDARD_EFFICIENCY).toFixed(1)}</span>L
          </p>
          <p className="text-center text-xs text-sub">{route.via}</p>
        </section>
        <ToolPagePromoCard promo={promo} page={ROUTE_GAS_COST_PATH} liters={null} />

        <div className="mt-8 space-y-10 text-[15px] leading-7 text-ink/90 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink">
          {tollRows.length > 1 && (
            <section>
              <h2>{route.name}の高速代が安い時間帯</h2>
              <dl className="space-y-3 rounded-2xl border border-line bg-surface p-4 text-sm">
                {tollRows.map(({ label, toll }) => (
                  <div key={label}>
                    <dt className="text-[13px] text-sub">{label}{TOLL_CONDITIONS[label]}</dt>
                    <dd className="flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`h-4 shrink-0 rounded-full ${toll.standard === cheapestToll ? "bg-accent" : "bg-faint"}`}
                        style={{ width: `${(toll.standard / maxToll) * 50}%` }}
                      />
                      <span className="whitespace-nowrap text-ink">
                        <span className="num font-bold">{yen(toll.standard)}</span> 円
                      </span>
                      <span className="ml-auto whitespace-nowrap text-xs text-sub">
                        軽 <span className="num">{yen(toll.kei)}</span>
                      </span>
                    </dd>
                  </div>
                ))}
              </dl>
              {cheapestNote && <p className="mt-3 text-sm">{cheapestNote}</p>}
            </section>
          )}

          <section>
            <h2>車種別の{route.toll ? "合計" : "ガソリン代"}</h2>
            <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
              <table className="w-full border-collapse text-sm">
                <caption className="sr-only">{route.name}の車種別の金額（円）。{route.toll ? "ガソリン代と高速代の合計" : "ガソリン代"}</caption>
                <thead>
                  <tr className="text-xs text-sub">
                    <th scope="col" className="px-3 pt-2.5 text-left font-medium">車種</th>
                    <th scope="col" className="px-3 pt-2.5 text-right font-medium">片道</th>
                    <th scope="col" className="px-3 pt-2.5 text-right font-medium">往復</th>
                  </tr>
                </thead>
                {carRows.map(({ id, label, efficiency, total: t }) => (
                  <tbody key={id} className="border-b border-line last:border-b-0">
                    <tr>
                      <th scope="row" className="px-3 pt-2.5 text-left text-[13px] font-medium text-ink">
                        {label}
                        <span className="ml-1.5 whitespace-nowrap text-xs font-normal text-sub">
                          <span className="num">{efficiency}</span>km/L
                        </span>
                      </th>
                      <td className="num px-3 pt-2.5 text-right font-bold text-ink">{yen(t.totalOneWay ?? t.gasOneWay)}</td>
                      <td className="num px-3 pt-2.5 text-right text-ink">{yen(t.totalRoundTrip ?? t.gasRoundTrip)}</td>
                    </tr>
                    <tr>
                      <td colSpan={3} className="px-3 pb-2.5 pt-1">
                        <CostBar gas={t.gasOneWay} toll={t.toll} max={maxCar} className="h-2.5" />
                        <span className="text-xs text-sub">
                          ガソリン代 片道 <span className="num">{yen(t.gasOneWay)}</span>・往復 <span className="num">{yen(t.gasRoundTrip)}</span>
                        </span>
                      </td>
                    </tr>
                  </tbody>
                ))}
              </table>
            </div>
            <p className="mt-3 text-sm">
              <Link href={ROUTE_INLINE_APP_LINK.href} data-ga-cta="route_inline" className={LINK}>
                {ROUTE_INLINE_APP_LINK.link}
              </Link>
            </p>
          </section>

          <section>
            <h2>割り勘すると 1 人いくら</h2>
            <ul className="grid grid-cols-3 gap-2 text-center">
              {splits.map(({ people, perPerson }) => (
                <li key={people} className="rounded-xl bg-surface px-2 py-3">
                  <span className="flex justify-center text-accent" aria-hidden="true">
                    {Array.from({ length: people }, (_, i) => (
                      <User key={i} className="h-4 w-4" />
                    ))}
                  </span>
                  <span className="block text-xs text-sub">{people}人</span>
                  <span className="num text-lg font-bold text-ink">{yen(perPerson)}</span>
                  <span className="text-xs text-sub"> 円</span>
                </li>
              ))}
            </ul>
            <p className="mt-2 text-xs text-sub">普通車・往復（{SPLIT_ROUNDING_NOTE}）</p>
            <p className="mt-3">
              <a
                href={routeWarikanLink(route)}
                data-ga-cta="route_warikan"
                className="block rounded-xl border border-accent/40 px-4 py-3 text-center text-sm font-bold text-accent hover:bg-surface"
              >
                {ROUTE_WARIKAN_LINK_TEXT}
              </a>
            </p>
          </section>

          <section>
            <h2>よくある質問</h2>
            <dl className="space-y-4">
              {faqs.map(({ q, a }) => (
                <div key={q}>
                  <dt className="font-bold text-ink">{q}</dt>
                  <dd className="mt-1 text-sub">{a}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section>
            <h2>計算の前提</h2>
            <ul className="list-disc space-y-1 pl-5 text-sm text-sub">
              <li>
                ガソリンはレギュラーの
                <a href={NATIONAL_GAS_PRICE.sourceUrl} target="_blank" rel="noopener noreferrer" className={LINK}>
                  {routePriceLabel()}
                </a>
              </li>
              <li>
                高速代は ETC 料金で、IC までの都市高速は含みません（
                <a href={ROUTE_DISTANCE_SOURCE.url} target="_blank" rel="noopener noreferrer" className={LINK}>
                  {ROUTE_DISTANCE_SOURCE.name}
                </a>
                、{route.retrieved ?? ROUTE_DISTANCE_SOURCE.tollRetrieved}確認）
              </li>
            </ul>
            <p className="mt-3 text-sm">
              <a href={routeGasCostLink(km)} className={LINK}>
                自分の車の燃費で計算する
              </a>
              <span aria-hidden="true" className="mx-2 text-faint">|</span>
              <Link href={ANNUAL_GAS_COST_PATH} className={LINK}>
                月と年のガソリン代を計算する
              </Link>
            </p>
          </section>

          <RouteCta />

          <section>
            <h2>ほかの区間</h2>
            <div className="mb-3">
              <DriveCostLink />
            </div>
            <ul className="space-y-1 text-sm">
              {neighbors.map((r) => {
                const t = standardTotal(r);
                return (
                  <li key={r.id}>
                    <Link href={routePath(r)} className={`inline-flex min-h-8 items-center ${LINK}`}>
                      {r.name}
                    </Link>
                    <span className="text-sub">
                      {" "}
                      普通車・片道 <span className="num">{yen(t.totalOneWay ?? t.gasOneWay)}</span> 円
                      {t.totalOneWay == null ? "（ガソリン代のみ）" : ""}
                    </span>
                  </li>
                );
              })}
            </ul>
            <p className="mt-2 text-sm">
              <Link href={ROUTE_GAS_COST_PATH} className={`inline-flex min-h-8 items-center ${LINK}`}>
                主要{ROUTES.length}区間の一覧を見る
              </Link>
            </p>
          </section>
        </div>

        <nav aria-label="関連ページ" className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-6 text-sm text-sub">
          <Link href="/" className="inline-flex min-h-10 items-center hover:text-ink">FuelLens のトップ</Link>
          {otherToolLinks(ROUTE_GAS_COST_PATH).map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-10 items-center hover:text-ink">{l.label}</Link>
          ))}
          <Link href="/privacy" className="inline-flex min-h-10 items-center hover:text-ink">プライバシーポリシー</Link>
          <Link href="/terms" className="inline-flex min-h-10 items-center hover:text-ink">利用規約</Link>
        </nav>
      </main>
    </div>
  );
}
