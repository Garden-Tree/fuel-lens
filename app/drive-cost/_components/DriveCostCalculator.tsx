"use client";

import { useEffect, useId, useRef, useState } from "react";
import { CarFront } from "lucide-react";
import CostBar, { Dot } from "@/app/route-gas-cost/_components/CostBar";
import { CalculatorField, SegmentedControl, type SegmentedOption } from "@/components/ui";
import { trackEvent } from "@/lib/analytics/events";
import {
  NEXCO_SEARCH_URL,
  PICKED_PLACE_NAME,
  defaultDeparture,
  driveCost,
  driveWarikanLink,
  isAfterTollRevision,
  toWaypoint,
  type DriveCostErrorResponse,
  type DrivePlace,
  type DriveRoute,
  type LatLng,
  type PlaceLocationResponse,
  type PlaceSuggestion,
  type PointNameResponse,
} from "@/lib/driveCost";
import { EXAMPLE_PRICE, formatPrice } from "@/lib/gasCostPage";
import { parsePositiveField } from "@/lib/numericField";
import { readOwnEfficiency } from "@/lib/ownEfficiency";
import { formatDuration } from "@/lib/routeDetailPage";
import { STANDARD_EFFICIENCY, yen } from "@/lib/routeGasCostPage";
import DriveMap, { type PlaceKind } from "./DriveMap";
import PlaceField from "./PlaceField";

type Trip = "oneway" | "round";
const TRIPS: readonly SegmentedOption<Trip>[] = [
  { value: "oneway", label: "片道" },
  { value: "round", label: "往復" },
];

type Found = { departure: string; route: DriveRoute };

const post = (path: string, body: unknown) =>
  fetch(`/api/drive-cost/${path}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

/** 地図か地名で 2 地点を選び、高速代とガソリン代を出す。入力は state にだけ持ち、どこにも保存しない */
export default function DriveCostCalculator({ mapKey }: { mapKey: string }) {
  const id = useId();
  const [places, setPlaces] = useState<Record<PlaceKind, DrivePlace | null>>({ from: null, to: null });
  const { from, to } = places;
  /** 条件を変えた回数。検索中に変わったら、古い条件の結果を捨てる */
  const revision = useRef(0);
  const resultRef = useRef<HTMLElement>(null);
  const [departure, setDeparture] = useState("");
  const [efficiency, setEfficiency] = useState(String(STANDARD_EFFICIENCY));
  const [efficiencyHint, setEfficiencyHint] = useState("普通車の目安");
  const [price, setPrice] = useState(formatPrice(EXAMPLE_PRICE));
  const [trip, setTrip] = useState<Trip>("oneway");
  const [found, setFound] = useState<Found | null>(null);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);

  // 時刻と端末の記録はサーバーで分からないので、マウント後に入れる
  useEffect(() => {
    setDeparture(defaultDeparture(new Date()));
    let cancelled = false;
    void readOwnEfficiency().then((own) => {
      if (cancelled || !own) return;
      setEfficiency(own.efficiency.toFixed(1));
      setEfficiencyHint(`${own.vehicleName}の記録の平均`);
    });
    return () => {
      cancelled = true;
    };
  }, []);

  /** 条件を変えたら、前の条件の結果は消す */
  const resetResult = () => {
    revision.current += 1;
    setFound(null);
    setError("");
    setLoading(false);
  };
  const setPlace = (kind: PlaceKind, place: DrivePlace | null) => {
    resetResult();
    setPlaces((prev) => ({ ...prev, [kind]: place }));
  };
  /** 選んだ地点に、後から分かった座標や地名を足す。待つ間に別の地点へ変わっていたら何もしない */
  const fillPlace = async (kind: PlaceKind, place: DrivePlace, path: string, body: unknown) => {
    try {
      const res = await post(path, body);
      if (!res.ok) return;
      const extra = (await res.json()) as PlaceLocationResponse | PointNameResponse;
      setPlaces((prev) => (prev[kind] === place ? { ...prev, [kind]: { ...place, ...extra } } : prev));
    } catch {
      // ピンや地名が出ないだけで、計算はできる
    }
  };
  const choose = (kind: PlaceKind) => (suggestion: PlaceSuggestion, session: string) => {
    const place: DrivePlace = { ...suggestion };
    setPlace(kind, place);
    void fillPlace(kind, place, "place", { placeId: suggestion.placeId, session });
  };
  const pick = (kind: PlaceKind, location: LatLng) => {
    const place: DrivePlace = { name: PICKED_PLACE_NAME, area: "", location };
    setPlace(kind, place);
    void fillPlace(kind, place, "point", { location });
  };

  const search = async () => {
    const origin = from && toWaypoint(from);
    const destination = to && toWaypoint(to);
    if (!origin || !destination) {
      setError(`${origin ? "目的地" : "出発地"}を、地図か候補から選んでください。`);
      return;
    }
    resetResult();
    setLoading(true);
    const current = revision.current;
    try {
      const res = await post("route", { origin, destination, departure });
      const json = (await res.json()) as DriveRoute & Partial<DriveCostErrorResponse>;
      if (current !== revision.current) return;
      if (res.ok) {
        setFound({ departure, route: json });
        trackEvent("drive_cost_calculate", {
          toll: json.toll == null ? "unknown" : json.toll > 0 ? "yes" : "none",
          picked_on_map: !from.placeId || !to.placeId,
        });
      } else setError(json.error ?? "取得できませんでした。");
    } catch {
      if (current === revision.current) setError("通信できませんでした。もう一度お試しください。");
    } finally {
      if (current === revision.current) setLoading(false);
    }
  };

  useEffect(() => {
    if (found) resultRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }, [found]);

  const eff = parsePositiveField("燃費", efficiency, { max: 100 });
  const unit = parsePositiveField("ガソリン単価", price, { max: 1000 });
  const cost = found && eff.value && unit.value ? driveCost(found.route, eff.value, unit.value, trip === "round") : null;

  return (
    <>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void search();
        }}
        className="rounded-hero border border-line bg-surface p-4 sm:p-6"
      >
        <p className="mb-2 text-sm text-ink">地図を押して出発地と目的地を選べます</p>
        <DriveMap apiKey={mapKey} from={from?.location} to={to?.location} polyline={found?.route.polyline ?? ""} onPick={pick} />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          <PlaceField label="出発地" placeholder="例: 東京駅" value={from} onClear={() => setPlace("from", null)} onChoose={choose("from")} />
          <PlaceField label="目的地" placeholder="例: 名古屋駅" value={to} onClear={() => setPlace("to", null)} onChoose={choose("to")} />
        </div>
        <label htmlFor={`${id}-departure`} className="mt-3 block text-sm font-medium text-ink">
          出発日時
        </label>
        <input
          id={`${id}-departure`}
          type="datetime-local"
          required
          value={departure}
          onChange={(e) => {
            resetResult();
            setDeparture(e.target.value);
          }}
          className="mt-1.5 h-11 w-full min-w-0 rounded-xl border border-border bg-ground px-3 text-base text-ink [color-scheme:dark] focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        />
        <div className="mt-4 grid grid-cols-2 gap-3">
          <CalculatorField
            id={`${id}-efficiency`}
            label="燃費"
            unit="km/L"
            value={efficiency}
            onChange={(value) => {
              setEfficiency(value);
              setEfficiencyHint("");
            }}
            hint={efficiencyHint || undefined}
            error={eff.error}
          />
          <CalculatorField id={`${id}-price`} label="ガソリン単価" unit="円/L" value={price} onChange={setPrice} error={unit.error} />
        </div>
        <button
          type="submit"
          disabled={loading}
          className="mt-5 h-12 w-full rounded-xl bg-accent text-base font-bold text-ground transition-colors hover:bg-accent/90 focus:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-60"
        >
          {loading ? "計算しています…" : "計算する"}
        </button>
        {error && (
          <p role="alert" className="mt-3 text-sm text-red-400">
            {error}
          </p>
        )}
      </form>

      <div aria-live="polite">
        {found && cost && eff.value && unit.value && (
          <section ref={resultRef} aria-label="計算の結果" className="scroll-mb-4 mt-5 rounded-hero border border-line bg-surface p-4 sm:p-6">
            <SegmentedControl aria-label="片道・往復" options={TRIPS} value={trip} onChange={setTrip} className="bg-ground!" />
            <p className="mt-4 text-center text-xs text-sub">{cost.toll == null ? "ガソリン代だけ" : "合計"}</p>
            <p className="text-center text-ink">
              <span className="num text-[34px] font-bold leading-10">{yen(cost.total)}</span> 円
            </p>
            <CostBar gas={cost.gas} toll={cost.toll || null} max={Math.max(cost.total, 1)} className="mt-3 h-4" />
            <div className="mt-2 flex flex-wrap justify-between gap-x-4 text-[13px] text-sub">
              {cost.toll == null ? (
                <span className="text-warn">高速代は取得できませんでした</span>
              ) : (
                <span>
                  <Dot className="bg-accent" />
                  高速代 <span className="num text-ink">{yen(cost.toll)}</span> 円
                </span>
              )}
              <span>
                <Dot className="bg-money" />
                ガソリン代 <span className="num text-ink">{yen(cost.gas)}</span> 円
              </span>
            </div>

            <div className="mt-5 flex items-center gap-2 text-[13px] font-bold text-ink">
              <span className="max-w-[35%] truncate">{from?.name}</span>
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full border-2 border-accent" />
              <span aria-hidden="true" className="h-0.5 flex-1 bg-accent/50" />
              <CarFront className="h-5 w-5 shrink-0 text-accent" aria-hidden="true" />
              <span aria-hidden="true" className="h-0.5 flex-1 bg-accent/50" />
              <span aria-hidden="true" className="h-2.5 w-2.5 shrink-0 rounded-full bg-accent" />
              <span className="max-w-[35%] truncate">{to?.name}</span>
            </div>
            <p className="mt-1 text-center text-xs text-sub">
              片道 <span className="num">{Math.round(found.route.km)}</span>km・約{formatDuration(found.route.durationMin)}
            </p>
            <p className="text-center text-xs text-sub">{found.route.via}</p>

            <a
              href={driveWarikanLink(found.route, eff.value, unit.value, trip === "round")}
              data-ga-cta="route_warikan"
              className="mt-4 block rounded-xl border border-accent/40 px-4 py-3 text-center text-sm font-bold text-accent hover:bg-surface-2"
            >
              この金額を割り勘する
            </a>

            {isAfterTollRevision(found.departure) && (
              <p className="mt-4 text-xs text-warn">高速料金は2027年2月4日に変わります。この金額には新しい料金が反映されていないことがあります。</p>
            )}
            <p className="mt-4 border-t border-line pt-3 text-xs text-sub">
              高速代は普通車・ETC の目安{trip === "round" && "で、往復は行きの 2 倍"}（<span translate="no">Google Maps</span>）。
              <a href={NEXCO_SEARCH_URL} target="_blank" rel="noopener" className="text-accent underline underline-offset-2 hover:no-underline">
                NEXCO 西日本の料金検索で確かめる
              </a>
            </p>
          </section>
        )}
      </div>
    </>
  );
}
