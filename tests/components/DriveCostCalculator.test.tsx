import { act } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import DriveCostCalculator from "@/app/drive-cost/_components/DriveCostCalculator";
import type { DriveRoute, LatLng } from "@/lib/driveCost";

// 地図は Google の読み込みが要るので差し替え、「押した場所」を渡せるようにする
type MapProps = { from?: LatLng; to?: LatLng; polyline: string; onPick: (kind: "from" | "to", location: LatLng) => void };
let map: MapProps;
vi.mock("@/app/drive-cost/_components/DriveMap", () => ({
  default: (props: MapProps) => {
    map = props;
    return null;
  },
}));

const STATIONS: Record<string, { placeId: string; name: string; area: string }> = {
  東京駅: { placeId: "ChIJ_tokyo_station", name: "東京駅", area: "東京都千代田区" },
  名古屋駅: { placeId: "ChIJ_nagoya_station", name: "名古屋駅", area: "愛知県名古屋市" },
};
let route: DriveRoute;
let routeGate: Promise<void> | null;
const calls = (path: string) => fetchMock.mock.calls.filter(([url]) => url.endsWith(path)).map(([, init]) => JSON.parse(init.body as string));
const fetchMock = vi.fn(async (url: string, init: RequestInit) => {
  if (url.endsWith("/route")) {
    await routeGate;
    return Response.json(route);
  }
  if (url.endsWith("/place")) return Response.json({ location: { lat: 35.68, lng: 139.76 } });
  if (url.endsWith("/point")) return Response.json({ name: "名古屋市中村区名駅", area: "愛知県" });
  const { query } = JSON.parse(init.body as string) as { query: string };
  return Response.json({ places: STATIONS[query] ? [STATIONS[query]] : [] });
});

async function chooseStation(user: ReturnType<typeof userEvent.setup>, label: string, name: string) {
  await user.type(screen.getByLabelText(label), name);
  await user.click(await screen.findByRole("option", { name: new RegExp(name) }, { timeout: 2000 }));
}
async function search() {
  const user = userEvent.setup();
  render(<DriveCostCalculator mapKey="k" />);
  await chooseStation(user, "出発地", "東京駅");
  await chooseStation(user, "目的地", "名古屋駅");
  await user.click(screen.getByRole("button", { name: "計算する" }));
  await screen.findByRole("region", { name: "計算の結果" });
  return user;
}

describe("DriveCostCalculator", () => {
  beforeEach(() => {
    route = { km: 130, durationMin: 100, via: "東名高速道路", toll: 3000, polyline: "abc" };
    routeGate = null;
    fetchMock.mockClear();
    vi.stubGlobal("fetch", fetchMock);
    localStorage.clear();
  });
  afterEach(() => vi.unstubAllGlobals());

  it("候補を選んで計算し、往復に替えても API を呼び直さない", async () => {
    const user = await search();
    const result = screen.getByRole("region", { name: "計算の結果" });
    expect(result).toHaveTextContent("高速代 3,000 円");
    expect(map.polyline).toBe("abc");
    const count = fetchMock.mock.calls.length;
    await user.click(screen.getByRole("button", { name: "往復" }));
    expect(result).toHaveTextContent("高速代 6,000 円");
    expect(fetchMock.mock.calls.length).toBe(count);
  });

  it("候補を選ぶとピンの座標が入り、検索と同じ ID を使う", async () => {
    const user = userEvent.setup();
    render(<DriveCostCalculator mapKey="k" />);
    await chooseStation(user, "出発地", "東京駅");
    await waitFor(() => expect(map.from).toEqual({ lat: 35.68, lng: 139.76 }));
    expect(calls("/place")[0].session).toBe(calls("/places")[0].session);
  });

  it("地図で選んだ 2 地点で計算し、欄に地名が入る", async () => {
    const user = userEvent.setup();
    render(<DriveCostCalculator mapKey="k" />);
    act(() => map.onPick("from", { lat: 35.1, lng: 136.9 }));
    act(() => map.onPick("to", { lat: 34.7, lng: 135.5 }));
    await waitFor(() => expect(screen.getByLabelText("目的地")).toHaveValue("名古屋市中村区名駅"));
    await user.click(screen.getByRole("button", { name: "計算する" }));
    await screen.findByRole("region", { name: "計算の結果" });
    expect(calls("/route")[0]).toMatchObject({ origin: { location: { lat: 35.1, lng: 136.9 } }, destination: { location: { lat: 34.7, lng: 135.5 } } });
  });

  it("検索中に地点を変えたら、前の地点の結果は出さない", async () => {
    let release = () => {};
    routeGate = new Promise((resolve) => (release = resolve));
    const user = userEvent.setup();
    render(<DriveCostCalculator mapKey="k" />);
    act(() => map.onPick("from", { lat: 35.1, lng: 136.9 }));
    act(() => map.onPick("to", { lat: 34.7, lng: 135.5 }));
    await user.click(screen.getByRole("button", { name: "計算する" }));
    act(() => map.onPick("to", { lat: 33.6, lng: 130.4 }));
    await act(async () => release());
    expect(screen.queryByRole("region", { name: "計算の結果" })).toBeNull();
    expect(screen.getByRole("button", { name: "計算する" })).toBeEnabled();
  });

  it("高速代が取れなければ 0 円と出さない", async () => {
    route.toll = null;
    await search();
    const result = screen.getByRole("region", { name: "計算の結果" });
    expect(result).toHaveTextContent("高速代は取得できませんでした");
    expect(result).toHaveTextContent("ガソリン代だけ");
  });

  it("地点を選ばずに計算すると案内を出し、経路は聞かない", async () => {
    const user = userEvent.setup();
    render(<DriveCostCalculator mapKey="k" />);
    await user.click(screen.getByRole("button", { name: "計算する" }));
    expect(screen.getByRole("alert")).toHaveTextContent("出発地を、地図か候補から選んでください");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("この端末の記録があれば、その車の平均燃費を入れる", async () => {
    const base = { gas_station: null, price_per_unit: null, total_cost: null, vehicle_id: "default-car", fuel_efficiency: null };
    localStorage.setItem(
      "fuel_lens_data",
      JSON.stringify([
        { ...base, id: "1", date: "2026-12-01", total_distance: 400, fuel_amount: 20, created_at: "2026-12-01T00:00:00Z" },
        { ...base, id: "2", date: "2026-12-10", total_distance: 440, fuel_amount: 20, created_at: "2026-12-10T00:00:00Z" },
      ])
    );
    render(<DriveCostCalculator mapKey="k" />);
    expect(await screen.findByText("メインカーの記録の平均")).toBeInTheDocument();
    expect(screen.getByLabelText("燃費")).toHaveValue("21.0");
  });
});
