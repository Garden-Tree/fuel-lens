import { buildExcelTemplateCsv, EXCEL_TEMPLATE_FILENAME } from "@/lib/fuelLogExcelPage";

// 燃費管理のひな形（計算式入りの CSV）。内容は固定なのでビルド時に作る。検索結果にはファイルではなく説明ページを出す
export const dynamic = "force-static";

export function GET() {
  return new Response(buildExcelTemplateCsv(), {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": `attachment; filename="${EXCEL_TEMPLATE_FILENAME}"`,
      "X-Robots-Tag": "noindex",
    },
  });
}
