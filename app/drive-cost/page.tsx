import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import RouteCta from "@/app/route-gas-cost/_components/RouteCta";
import { PublicPageHeader } from "@/components/LegalPage";
import {
  DRIVE_COST_DESCRIPTION,
  DRIVE_COST_FAQS,
  DRIVE_COST_PAGE_TITLE,
  DRIVE_COST_PATH,
  buildDriveCostJsonLd,
} from "@/lib/driveCost";
import { otherToolLinks } from "@/lib/publicNav";
import { driveCostKeys } from "@/lib/server/driveCost/keys";
import DriveCostCalculator from "./_components/DriveCostCalculator";

// ログイン不要の、地図で 2 地点を選んで高速代とガソリン代を出すページ。ページは静的で、Google の鍵が無いビルドでは 404。

export const metadata: Metadata = {
  title: { absolute: DRIVE_COST_PAGE_TITLE },
  description: DRIVE_COST_DESCRIPTION,
  alternates: { canonical: DRIVE_COST_PATH },
  openGraph: {
    title: DRIVE_COST_PAGE_TITLE,
    description: DRIVE_COST_DESCRIPTION,
    url: DRIVE_COST_PATH,
    type: "website",
    locale: "ja_JP",
    siteName: "FuelLens",
  },
};

export default function DriveCostPage() {
  const keys = driveCostKeys();
  if (!keys) notFound();
  return (
    <div className="min-h-screen bg-ground font-sans text-ink">
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: buildDriveCostJsonLd() }} />
      <PublicPageHeader />
      <main className="mx-auto max-w-[720px] px-4 pb-16 pt-8">
        <h1 className="text-2xl font-bold">高速代とガソリン代の計算</h1>
        <div className="mt-5">
          <DriveCostCalculator mapKey={keys.browser} />
        </div>

        <div className="mt-12 space-y-10 text-[15px] leading-7 text-ink/90 [&_h2]:mb-3 [&_h2]:text-lg [&_h2]:font-bold [&_h2]:text-ink">
          <section>
            <h2>よくある質問</h2>
            <dl className="divide-y divide-line rounded-2xl bg-surface">
              {DRIVE_COST_FAQS.map(({ q, a }) => (
                <div key={q} className="px-4 py-4">
                  <dt className="font-bold text-ink">{q}</dt>
                  <dd className="mt-1.5 text-sm leading-6 text-sub">{a}</dd>
                </div>
              ))}
            </dl>
          </section>
          <RouteCta />
        </div>

        <nav aria-label="関連ページ" className="mt-12 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-6 text-sm text-sub">
          <Link href="/" className="inline-flex min-h-10 items-center hover:text-ink">FuelLens のトップ</Link>
          {otherToolLinks(DRIVE_COST_PATH).map((l) => (
            <Link key={l.href} href={l.href} className="inline-flex min-h-10 items-center hover:text-ink">{l.label}</Link>
          ))}
          <Link href="/privacy" className="inline-flex min-h-10 items-center hover:text-ink">プライバシーポリシー</Link>
          <Link href="/terms" className="inline-flex min-h-10 items-center hover:text-ink">利用規約</Link>
        </nav>
      </main>
    </div>
  );
}
