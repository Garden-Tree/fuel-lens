import type { Metadata } from "next";
import Link from "next/link";
import { ChevronRight, Fuel, Gauge, NotebookPen, ReceiptText, RotateCcw, Route } from "lucide-react";
import { PublicPageHeader } from "@/components/LegalPage";
import AppQrHandoff from "@/components/AppQrHandoff";
import StepFlow, { type FlowStep } from "@/components/guide/StepFlow";
import { otherGuideLinks, otherToolLinks } from "@/lib/publicNav";
import {
  FUEL_LOG_DESCRIPTION,
  FUEL_LOG_EXAMPLE,
  FUEL_LOG_PAGE_TITLE,
  FUEL_LOG_PATH,
  buildFuelLogJsonLd,
  fuelLogExample,
  FUEL_LOG_FAQS,
  sampleLog,
} from "@/lib/fuelLogPage";
import { FUEL_LOG_EXCEL_PATH } from "@/lib/fuelLogExcelPage";
import { aiAvailabilityCopy } from "@/lib/landingPage";
import { isTrialEnabled } from "@/lib/server/analyze/trialCookie";

// 燃費を記録し続けたい人向けの入口（ログイン不要・静的）。新しい機能は持たず、記録のつけ方とアプリの既存の機能を説明する。
// AI の読み取りの可否はお試し（TRIAL_COOKIE_SECRET）の有無で文言を切り替える（静的描画なのでビルド時の値）。
// OG 画像は同じフォルダの opengraph-image.tsx・twitter-image.tsx（ファイル規約）が付く。

export const metadata: Metadata = {
  title: { absolute: FUEL_LOG_PAGE_TITLE },
  description: FUEL_LOG_DESCRIPTION,
  alternates: { canonical: FUEL_LOG_PATH },
  openGraph: {
    title: FUEL_LOG_PAGE_TITLE,
    description: FUEL_LOG_DESCRIPTION,
    url: FUEL_LOG_PATH,
    type: "website",
    locale: "ja_JP",
    siteName: "FuelLens",
  },
  twitter: {
    card: "summary_large_image",
    title: FUEL_LOG_PAGE_TITLE,
    description: FUEL_LOG_DESCRIPTION,
  },
};

const linkClass = "text-accent underline underline-offset-2 hover:no-underline";

const FLOW: readonly FlowStep[] = [
  { icon: Fuel, label: "満タンに" },
  { icon: RotateCcw, label: "0 に戻す" },
  { icon: Route, label: "走る" },
  { icon: NotebookPen, label: "満タンで記録" },
];

/** 記入例の棒の長さの基準（km/L）。右に数値を置く余白を残す */
const BAR_MAX = 22;

export default function FuelLogPage() {
  const trialEnabled = isTrialEnabled();
  const aiCopy = aiAvailabilityCopy(trialEnabled);
  const example = fuelLogExample();
  const sample = sampleLog();
  const receiptItems = [
    { name: "給油日", value: "10/12" },
    { name: "給油量", value: `${FUEL_LOG_EXAMPLE.amount} L` },
    { name: "金額", value: `${FUEL_LOG_EXAMPLE.cost.toLocaleString("ja-JP")} 円` },
  ];
  return (
    <div className="min-h-screen bg-ground font-sans text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildFuelLogJsonLd(FUEL_LOG_FAQS) }} />
      <PublicPageHeader />
      <main className="mx-auto max-w-[720px] px-4 pb-16 pt-8">
        <h1 className="text-2xl font-bold leading-9">
          燃費記録のつけ方
          <span className="mt-1 block text-lg text-sub">給油のたびに 4 つの数字を残す</span>
        </h1>
        <p className="mt-2 text-sm">
          <Link href="/app" data-ga-cta="guide_top" className={linkClass}>
            写真 1 枚で記録できるアプリ（無料）を開く
          </Link>
        </p>

        <div className="mt-10 space-y-10 text-[15px] leading-7 text-ink/90 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p+p]:mt-2 [&_p+ul]:mt-2 [&_strong]:text-ink [&_ul]:list-disc [&_ul]:pl-5">
          <section>
            <h2>残す 4 つの数字</h2>
            <div className="grid grid-cols-2 gap-3">
              <div className="rounded-2xl border border-line bg-surface p-4">
                <p className="flex items-center gap-1.5 text-[13px] font-bold text-sub">
                  <ReceiptText className="h-4 w-4 text-accent" aria-hidden="true" />
                  レシート
                </p>
                <dl className="mt-2 text-sm leading-6">
                  {receiptItems.map(({ name, value }) => (
                    <div key={name} className="flex justify-between gap-2">
                      <dt className="text-sub">{name}</dt>
                      <dd className="num text-ink">{value}</dd>
                    </div>
                  ))}
                </dl>
              </div>
              <div className="rounded-2xl border border-line bg-surface p-4">
                <p className="flex items-center gap-1.5 text-[13px] font-bold text-sub">
                  <Gauge className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
                  トリップメーター
                </p>
                <p className="mt-2 text-ink">
                  <span className="num text-2xl font-bold">{FUEL_LOG_EXAMPLE.distance}</span> km
                </p>
                <p className="text-xs leading-5 text-sub">前回の給油から走った距離</p>
              </div>
            </div>
            <p className="mt-3 rounded-2xl bg-surface-2 px-4 py-3 text-center text-ink">
              <span className="num">{FUEL_LOG_EXAMPLE.distance}</span> km ÷ <span className="num">{FUEL_LOG_EXAMPLE.amount}</span> L ＝{" "}
              <span className="num text-xl font-bold text-accent">{example.efficiency.toFixed(1)}</span> km/L
            </p>
          </section>

          <section>
            <h2>給油の流れ</h2>
            <StepFlow label="給油の流れ" steps={FLOW} />
            <p className="mt-3 text-center text-sm text-sub">記録したら 2 に戻ります。</p>
          </section>

          <section>
            <h2>6 回分の記入例</h2>
            <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">燃費記録の記入例</caption>
                <thead>
                  <tr className="border-b border-line text-xs text-sub">
                    <th scope="col" className="whitespace-nowrap px-2 py-2 font-medium">給油日</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">km</th>
                    <th scope="col" className="px-2 py-2 text-right font-medium">L</th>
                    <th scope="col" className="w-1/2 px-2 py-2 font-medium">燃費（km/L）</th>
                  </tr>
                </thead>
                <tbody>
                  {sample.rows.map((r) => (
                    <tr key={r.date} className="border-b border-line last:border-b-0">
                      <th scope="row" className="num px-2 py-2.5 font-medium text-ink">{r.date}</th>
                      <td className="num px-2 py-2.5 text-right">{r.distance ?? "—"}</td>
                      <td className="num px-2 py-2.5 text-right">{r.amount}</td>
                      <td className="px-2 py-2.5">
                        {r.efficiency == null ? (
                          <span className="rounded-md bg-warn-bg px-2 py-0.5 text-xs text-warn">{r.note}</span>
                        ) : (
                          <span className="flex items-center gap-2">
                            <span
                              aria-hidden="true"
                              className="h-3 rounded-full bg-accent"
                              style={{ width: `${(r.efficiency / BAR_MAX) * 100}%` }}
                            />
                            <span className="num font-bold text-ink">{r.efficiency.toFixed(1)}</span>
                          </span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <ul className="mt-3">
              <li>部分給油の分は次の満タン給油と合わせて計算します。</li>
              <li>給油を 1 回記録し忘れたら、次の 1 回は燃費を出しません。</li>
            </ul>
            <p className="mt-3 rounded-2xl bg-surface-2 px-4 py-3 text-center text-ink">
              <span className="block text-xs text-sub">平均燃費（燃費が出た区間の合計）</span>
              <span className="num">{sample.totalKm.toLocaleString("ja-JP")}</span> km ÷ <span className="num">{sample.totalL}</span> L ＝{" "}
              <span className="num text-xl font-bold text-accent">{sample.average.toFixed(1)}</span> km/L
            </p>
            <p className="mt-3 text-sm">
              <Link href="/calc" className={linkClass}>1 回分だけ計算する</Link>
              <span aria-hidden="true" className="mx-2 text-faint">|</span>
              <Link href={FUEL_LOG_EXCEL_PATH} className={linkClass}>エクセルで管理する</Link>
            </p>
          </section>

          <section aria-labelledby="fuel-log-cta" className="rounded-hero border border-accent/40 bg-surface p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-accent">
                <NotebookPen className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 id="fuel-log-cta" className="mb-1! text-base! leading-6">
                  次の給油から写真で燃費を記録する
                </h2>
                <p className="text-sm leading-6 text-sub">
                  レシートとメーターを一緒に撮ると、AI が数字を読み取って燃費を計算します。
                </p>
              </div>
            </div>
            <div className="mt-4 flex flex-col gap-2 sm:flex-row sm:items-center sm:gap-4">
              <Link
                href="/app"
                data-ga-cta="cta_box"
                className="inline-flex h-11 items-center justify-center gap-1 rounded-xl bg-accent px-5 text-sm font-bold text-ground transition-colors hover:bg-accent/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              >
                アプリを使う（無料）
                <ChevronRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <p className="text-xs text-sub">{aiCopy.calcNote}</p>
            </div>
            <AppQrHandoff />
          </section>

          <section>
            <h2>よくある質問</h2>
            <dl className="divide-y divide-line rounded-2xl bg-surface">
              {FUEL_LOG_FAQS.map(({ q, a }) => (
                <div key={q} className="px-4 py-4">
                  <dt className="font-bold text-ink">{q}</dt>
                  <dd className="mt-1.5 text-sm leading-6 text-sub">{a}</dd>
                </div>
              ))}
            </dl>
          </section>
        </div>

        <nav aria-label="関連ページ" className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-6 text-sm text-sub">
          <Link href="/" className="inline-flex min-h-10 items-center hover:text-ink">FuelLens のトップ</Link>
          {otherGuideLinks(FUEL_LOG_PATH).map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-10 items-center hover:text-ink">{l.label}</Link>
          ))}
          {otherToolLinks(FUEL_LOG_PATH).map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-10 items-center hover:text-ink">{l.label}</Link>
          ))}
          <Link href="/privacy" className="inline-flex min-h-10 items-center hover:text-ink">プライバシーポリシー</Link>
          <Link href="/terms" className="inline-flex min-h-10 items-center hover:text-ink">利用規約</Link>
        </nav>
      </main>
    </div>
  );
}
