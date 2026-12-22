"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { PLACE_QUERY_MIN, type DrivePlace, type PlaceSuggestion, type PlacesResponse } from "@/lib/driveCost";

/** 入力が止まってから候補を取るまでの時間（API の回数を抑える） */
export const PLACE_DEBOUNCE_MS = 500;

type Props = {
  label: string;
  placeholder: string;
  /** 選んだ地点（地図で選んだものも入る）。選ぶ前・書き換え中は null */
  value: DrivePlace | null;
  onClear: () => void;
  /** 候補を選んだとき。session は候補の検索に使った ID（座標の取得にも同じものを付ける） */
  onChoose: (place: PlaceSuggestion, session: string) => void;
};

/** 地名を入れて候補から選ぶ欄。文字のままだと別の場所に解釈されることがあるので、選ぶまで value は null */
export default function PlaceField({ label, placeholder, value, onClear, onChoose }: Props) {
  const id = useId();
  const [text, setText] = useState("");
  const [places, setPlaces] = useState<PlaceSuggestion[]>([]);
  const [active, setActive] = useState(-1);
  const [message, setMessage] = useState("");
  const query = value ? "" : text.trim();
  // 候補の検索から 1 つ選ぶまでを、Google 側で 1 回の検索として数えてもらうための ID
  const session = useRef("");

  useEffect(() => {
    if (query.length < PLACE_QUERY_MIN) return;
    const controller = new AbortController();
    const timer = setTimeout(async () => {
      try {
        session.current ||= Math.random().toString(36).slice(2, 12) + Date.now().toString(36);
        const res = await fetch("/api/drive-cost/places", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ query, session: session.current }),
          signal: controller.signal,
        });
        const json = (await res.json()) as PlacesResponse & { error?: string };
        if (controller.signal.aborted) return;
        setPlaces(res.ok ? json.places : []);
        setActive(-1);
        setMessage(res.ok ? (json.places.length === 0 ? "候補が見つかりませんでした。" : "") : (json.error ?? ""));
      } catch {
        if (!controller.signal.aborted) setMessage("候補を取得できませんでした。");
      }
    }, PLACE_DEBOUNCE_MS);
    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query]);

  const close = () => {
    setPlaces([]);
    setActive(-1);
  };
  const choose = (place: PlaceSuggestion) => {
    setMessage("");
    close();
    onChoose(place, session.current);
    session.current = "";
  };
  const onKeyDown = (e: KeyboardEvent) => {
    // 日本語の変換を確定する Enter では選ばない
    if (places.length === 0 || e.nativeEvent.isComposing) return;
    if (e.key === "ArrowDown") setActive((i) => (i + 1) % places.length);
    else if (e.key === "ArrowUp") setActive((i) => (i <= 0 ? places.length - 1 : i - 1));
    else if (e.key === "Enter") choose(places[Math.max(active, 0)]);
    else if (e.key === "Escape") close();
    else return;
    e.preventDefault();
  };

  return (
    <div className="relative min-w-0">
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      <input
        id={id}
        type="text"
        role="combobox"
        aria-expanded={places.length > 0}
        aria-controls={`${id}-list`}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${id}-${active}` : undefined}
        aria-describedby={`${id}-note`}
        autoComplete="off"
        placeholder={placeholder}
        value={value ? value.name : text}
        onChange={(e) => {
          setText(e.target.value);
          setMessage("");
          if (e.target.value.trim().length < PLACE_QUERY_MIN) close();
          if (value) onClear();
        }}
        onKeyDown={onKeyDown}
        onBlur={close}
        className="mt-1.5 h-11 w-full min-w-0 rounded-xl border border-border bg-ground px-3 text-base text-ink placeholder:text-faint focus:outline-none focus-visible:ring-2 focus-visible:ring-accent"
      />
      <ul
        id={`${id}-list`}
        role="listbox"
        aria-label={`${label}の候補`}
        hidden={places.length === 0}
        className="absolute inset-x-0 top-full z-10 mt-1 overflow-hidden rounded-xl border border-border bg-surface-2 shadow-lg"
      >
        {places.map((place, i) => (
          <li
            key={place.placeId}
            id={`${id}-${i}`}
            role="option"
            aria-selected={i === active}
            // 欄から離れる（onBlur で閉じる）前に選べるよう、mousedown の既定の動作を止める
            onMouseDown={(e) => e.preventDefault()}
            onClick={() => choose(place)}
            className={`cursor-pointer px-3 py-2 hover:bg-line ${i === active ? "bg-line" : ""}`}
          >
            <span className="block truncate text-sm text-ink">{place.name}</span>
            <span className="block truncate text-xs text-sub">{place.area}</span>
          </li>
        ))}
        {/* 地図を出さずに Google の候補を出すときに必要な表示。翻訳されると表記が変わるので止める */}
        <li role="presentation" translate="no" className="border-t border-line px-3 py-1 text-right text-xs text-sub">
          Google Maps
        </li>
      </ul>
      <p id={`${id}-note`} aria-live="polite" className="mt-1 truncate text-xs text-sub">
        {value ? value.area : message}
      </p>
    </div>
  );
}
