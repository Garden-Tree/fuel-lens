import type { Metadata } from "next";
import Link from "next/link";
import { ChartLine, Check, ChevronRight, Download, FileDown, FileSpreadsheet, FileUp, X } from "lucide-react";
import { PublicPageHeader } from "@/components/LegalPage";
import AppQrHandoff from "@/components/AppQrHandoff";
import StepFlow, { type FlowStep } from "@/components/guide/StepFlow";
import { otherGuideLinks, otherToolLinks } from "@/lib/publicNav";
import {
  AVERAGE_EXAMPLE,
  EXCEL_TEMPLATE_PATH,
  FUEL_LOG_EXCEL_FAQS,
  FUEL_LOG_EXCEL_DESCRIPTION,
  FUEL_LOG_EXCEL_PAGE_TITLE,
  FUEL_LOG_EXCEL_PATH,
  OPTIONAL_COLUMNS,
  averageExample,
  buildFuelLogExcelJsonLd,
  sheetColumns,
} from "@/lib/fuelLogExcelPage";
import { FUEL_LOG_PATH } from "@/lib/fuelLogPage";
import { aiAvailabilityCopy } from "@/lib/landingPage";
import { isTrialEnabled } from "@/lib/server/analyze/trialCookie";

// 燃費をエクセルで管理している人・始めたい人向けの入口（ログイン不要・静的）。新しい機能は持たず、
// 列の作り方と、設定画面の既存の取り込み（FuelLens の CSV、列名が違えば列を選ぶ汎用 CSV）で記録をアプリに移す方法を説明する。
// AI の読み取りの可否はお試し（TRIAL_COOKIE_SECRET）の有無で文言を切り替える（静的描画なのでビルド時の値）。
// OG 画像は同じフォルダの opengraph-image.tsx・twitter-image.tsx（ファイル規約）が付く。

export const metadata: Metadata = {
  title: { absolute: FUEL_LOG_EXCEL_PAGE_TITLE },
  description: FUEL_LOG_EXCEL_DESCRIPTION,
  alternates: { canonical: FUEL_LOG_EXCEL_PATH },
  openGraph: {
    title: FUEL_LOG_EXCEL_PAGE_TITLE,
    description: FUEL_LOG_EXCEL_DESCRIPTION,
    url: FUEL_LOG_EXCEL_PATH,
    type: "website",
    locale: "ja_JP",
    siteName: "FuelLens",
  },
  twitter: {
    card: "summary_large_image",
    title: FUEL_LOG_EXCEL_PAGE_TITLE,
    description: FUEL_LOG_EXCEL_DESCRIPTION,
  },
};

const linkClass = "text-accent underline underline-offset-2 hover:no-underline";

const FLOW: readonly FlowStep[] = [
  { icon: FileDown, label: "CSV で保存" },
  { icon: FileUp, label: "アプリに取り込む" },
  { icon: ChartLine, label: "グラフで見る" },
];

/** 平均燃費の棒の長さの基準（km/L）。右に数値を置く余白を残す */
const BAR_MAX = 20;

export default function FuelLogExcelPage() {
  const trialEnabled = isTrialEnabled();
  const aiCopy = aiAvailabilityCopy(trialEnabled);
  const columns = sheetColumns();
  const { byTotal, byMean } = averageExample();
  const averages = [
    { name: "距離の合計 ÷ 給油量の合計", value: byTotal, ok: true },
    { name: "燃費の列をそのまま平均", value: byMean, ok: false },
  ];
  return (
    <div className="min-h-screen bg-ground font-sans text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildFuelLogExcelJsonLd(FUEL_LOG_EXCEL_FAQS) }} />
      <PublicPageHeader />
      <main className="mx-auto max-w-[720px] px-4 pb-16 pt-8">
        <h1 className="text-2xl font-bold leading-9">
          燃費管理をエクセルで
          <span className="mt-1 block text-lg text-sub">計算式入りの無料テンプレート</span>
        </h1>
        <a
          href={EXCEL_TEMPLATE_PATH}
          download
          data-ga-cta="excel_template"
          className="mt-5 inline-flex h-12 items-center justify-center gap-2 rounded-xl bg-accent px-5 text-sm font-bold text-ground transition-colors hover:bg-accent/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-ground"
        >
          <Download className="h-4 w-4" aria-hidden="true" />
          テンプレートをダウンロード
        </a>
        <p className="mt-3 text-sm leading-6 text-sub">
          登録なしで使えます。CSV のまま保存すると計算式が消えるので、Excel で開いたら「Excel ブック」形式で保存してください。
        </p>

        <div className="mt-10 space-y-10 text-[15px] leading-7 text-ink/90 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink [&_li]:mt-1.5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p+p]:mt-2 [&_p+ul]:mt-2 [&_strong]:text-ink [&_ul]:list-disc [&_ul]:pl-5">
          <section>
            <h2>列と計算式</h2>
            <div className="overflow-x-auto rounded-2xl border border-line bg-surface">
              <table className="w-full border-collapse text-left text-sm">
                <caption className="sr-only">燃費管理のシートの列の例</caption>
                <tbody>
                  {columns.map(({ letter, header, input }) => {
                    const formula = input.startsWith("=");
                    return (
                      <tr key={header} className="border-b border-line last:border-b-0">
                        <td className="num w-9 border-r border-line bg-surface-2 py-2.5 text-center text-xs text-sub">{letter}</td>
                        <th scope="row" className="whitespace-nowrap px-3 py-2.5 font-medium text-ink">{header}</th>
                        <td className={`px-3 py-2.5 ${formula ? "bg-accent/10 text-accent" : ""}`}>
                          <code className="break-all text-[13px]">{input}</code>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm">
              <span aria-hidden="true" className="mr-1.5 inline-block h-3 w-3 rounded-sm bg-accent/40 align-[-1px]" />
              青い列は自動で計算されます。走行距離には前回の給油から走った距離を入れます。
            </p>
          </section>

          <section>
            <h2>平均燃費の出し方</h2>
            <figure className="rounded-2xl border border-line bg-surface p-4">
              <figcaption className="text-sm text-sub">
                {AVERAGE_EXAMPLE.map((r) => `${r.km} km・${r.liters} L`).join(" と ")} の 2 回なら
              </figcaption>
              <dl className="mt-3 space-y-3 text-sm">
                {averages.map(({ name, value, ok }) => (
                  <div key={name}>
                    <dt className="flex items-center gap-1.5 text-ink">
                      {ok ? <Check className="h-4 w-4 text-up" aria-label="正しい" /> : <X className="h-4 w-4 text-cost-up" aria-label="誤り" />}
                      {name}
                    </dt>
                    <dd className="mt-1 flex items-center gap-2">
                      <span
                        aria-hidden="true"
                        className={`h-4 rounded-full ${ok ? "bg-accent" : "bg-faint"}`}
                        style={{ width: `${(value / BAR_MAX) * 100}%` }}
                      />
                      <span className="num font-bold text-ink">{value.toFixed(1)}</span>
                    </dd>
                  </div>
                ))}
              </dl>
            </figure>
            <p className="mt-3 text-sm">
              部分給油の行は、次に満タンにした行と距離・給油量をそれぞれ合計してから割ります（<Link href={FUEL_LOG_PATH} className={linkClass}>記入例</Link>）。
            </p>
          </section>

          <section>
            <h2>エクセルの記録をアプリに移す</h2>
            <StepFlow label="アプリに移す手順" steps={FLOW} />
            <p className="mt-4 text-sm">
              <Link href="/settings" data-ga-cta="excel_import" className={linkClass}>
                設定
              </Link>
              画面の「インポート」から取り込みます。列名が違う表でも、取り込むときに列を選べます。
            </p>
            <details className="mt-3 rounded-2xl border border-line bg-surface px-4 py-3 text-sm">
              <summary className="cursor-pointer font-medium text-ink">一緒に取り込める列</summary>
              <dl className="mt-2">
                {OPTIONAL_COLUMNS.map(({ header, input }) => (
                  <div key={header} className="flex justify-between gap-3">
                    <dt className="shrink-0 text-ink">{header}</dt>
                    <dd className="text-right text-sub">{input}</dd>
                  </div>
                ))}
              </dl>
            </details>
          </section>

          <section aria-labelledby="fuel-log-excel-cta" className="rounded-hero border border-accent/40 bg-surface p-5 sm:p-6">
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-accent">
                <FileSpreadsheet className="h-5 w-5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <h2 id="fuel-log-excel-cta" className="mb-1! text-base! leading-6">
                  入力と計算はアプリに任せる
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
              {FUEL_LOG_EXCEL_FAQS.map(({ q, a }) => (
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
          {otherGuideLinks(FUEL_LOG_EXCEL_PATH).map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-10 items-center hover:text-ink">{l.label}</Link>
          ))}
          {otherToolLinks(FUEL_LOG_EXCEL_PATH).map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-10 items-center hover:text-ink">{l.label}</Link>
          ))}
          <Link href="/privacy" className="inline-flex min-h-10 items-center hover:text-ink">プライバシーポリシー</Link>
          <Link href="/terms" className="inline-flex min-h-10 items-center hover:text-ink">利用規約</Link>
        </nav>
      </main>
    </div>
  );
}
