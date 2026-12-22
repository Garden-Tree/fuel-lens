import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, within } from "@testing-library/react";
import FuelLogPage from "@/app/fuel-log/page";
import FuelLogExcelPage from "@/app/fuel-log-excel/page";
import { FUEL_LOG_FAQS } from "@/lib/fuelLogPage";
import { FUEL_LOG_EXCEL_FAQS } from "@/lib/fuelLogExcelPage";
import { RECORDS_CSV_BASE_HEADERS } from "@/lib/csv";
import { aiAvailabilityCopy } from "@/lib/landingPage";

afterEach(() => {
  vi.unstubAllEnvs();
});

const TOOL_HREFS = ["/calc", "/gas-cost", "/warikan", "/route-gas-cost", "/annual-gas-cost", "/fuel-convert", "/expense", "/fuelio"];

/** 本文と枠の /app へのリンクの data-ga-cta を集める */
function ctaPositions(): string[] {
  return screen
    .getAllByRole("link")
    .map((a) => a.getAttribute("data-ga-cta"))
    .filter((v): v is string => v !== null);
}

describe("/fuel-log", () => {
  it("記入例の表・FAQ 2 問・関連ページを出す", () => {
    render(<FuelLogPage />);
    const table = screen.getByRole("table", { name: "燃費記録の記入例" });
    expect(within(table).getAllByRole("row")).toHaveLength(7);
    for (const { q } of FUEL_LOG_FAQS) expect(screen.getByText(q)).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "関連ページ" });
    const hrefs = within(nav).getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["/", "/fuel-log-excel", ...TOOL_HREFS, "/privacy", "/terms"]);
  });

  it("例の燃費を出し、本文から燃費計算とエクセルのページにリンクする", () => {
    render(<FuelLogPage />);
    expect(screen.getAllByText("14.0")[0]).toBeInTheDocument();
    expect(screen.getByText("12.9")).toBeInTheDocument();
    expect(screen.getByText("13.9")).toBeInTheDocument();
    const underlined = screen.getAllByRole("link").filter((a) => a.className.includes("underline"));
    expect(underlined.find((a) => a.textContent === "1 回分だけ計算する")).toHaveAttribute("href", "/calc");
    expect(underlined.find((a) => a.textContent === "エクセルで管理する")).toHaveAttribute("href", "/fuel-log-excel");
  });

  it("アプリへの導線の位置を data-ga-cta で区別する", () => {
    render(<FuelLogPage />);
    expect(ctaPositions()).toEqual(["guide_top", "cta_box"]);
    expect(screen.getByRole("link", { name: /アプリを使う/ })).toHaveAttribute("href", "/app");
  });

  it("お試しの有無で AI の読み取りの案内を切り替える", () => {
    vi.stubEnv("TRIAL_COOKIE_SECRET", "");
    const { unmount } = render(<FuelLogPage />);
    expect(screen.getByText(aiAvailabilityCopy(false).calcNote)).toBeInTheDocument();
    unmount();
    vi.stubEnv("TRIAL_COOKIE_SECRET", "test-secret");
    render(<FuelLogPage />);
    expect(screen.getByText(aiAvailabilityCopy(true).calcNote)).toBeInTheDocument();
  });
});

describe("/fuel-log-excel", () => {
  it("列の表を FuelLens の CSV の列名から出す", () => {
    render(<FuelLogExcelPage />);
    const table = screen.getByRole("table");
    const headers = within(table).getAllByRole("rowheader").map((th) => th.textContent);
    expect(headers).toEqual([...RECORDS_CSV_BASE_HEADERS]);
  });

  it("FAQ 2 問・関連ページ・記録のつけ方へのリンク", () => {
    render(<FuelLogExcelPage />);
    for (const { q } of FUEL_LOG_EXCEL_FAQS) expect(screen.getByText(q)).toBeInTheDocument();
    const nav = screen.getByRole("navigation", { name: "関連ページ" });
    const hrefs = within(nav).getAllByRole("link").map((a) => a.getAttribute("href"));
    expect(hrefs).toEqual(["/", "/fuel-log", ...TOOL_HREFS, "/privacy", "/terms"]);
    const underlined = screen.getAllByRole("link").filter((a) => a.className.includes("underline"));
    expect(underlined.find((a) => a.textContent === "記入例")).toHaveAttribute("href", "/fuel-log");
  });

  it("導線の位置を data-ga-cta で区別し、取り込みは設定画面へ", () => {
    render(<FuelLogExcelPage />);
    expect(ctaPositions()).toEqual(["excel_template", "excel_import", "cta_box"]);
    expect(screen.getByRole("link", { name: "設定" })).toHaveAttribute("href", "/settings");
  });
});
