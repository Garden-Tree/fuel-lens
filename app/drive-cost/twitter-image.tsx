import { driveCostOg } from "@/lib/driveCost";
import { renderToolOgImage } from "@/lib/og/renderToolOgImage";

export const alt = driveCostOg().alt;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// Google Fonts をリクエスト時に取得するため、ビルド時に静的生成しない（app/opengraph-image.tsx と同じ理由）
export const dynamic = "force-dynamic";

export default async function Image() {
  return renderToolOgImage(driveCostOg().content);
}
