"use client";

import { useEffect, useRef, useState } from "react";
import type { LatLng } from "@/lib/driveCost";
import { loadGoogleMaps, onMapsAuthFailure } from "@/lib/googleMapsLoader";

export type PlaceKind = "from" | "to";

type Props = {
  apiKey: string;
  from?: LatLng;
  to?: LatLng;
  /** 経路の線（Routes API の encodedPolyline）。無ければ引かない */
  polyline: string;
  onPick: (kind: PlaceKind, location: LatLng) => void;
};

/** 本州がおおむね入る初期表示 */
const INITIAL = { center: { lat: 36.2, lng: 137.6 }, zoom: 6 };
const PIN = { from: { text: "発", color: "#34d399" }, to: { text: "着", color: "#f87171" } } as const;
/** 細いピンの形。先端 (0, 0) が地点を指し、頭（中心 PIN_HEAD_Y）に「発」「着」を書く */
const PIN_PATH = "M0,0 L-1.5,-20 C-2.5,-25 -13,-26 -13,-37 A13,13 0 1 1 13,-37 C13,-26 2.5,-25 1.5,-20 Z";
const PIN_HEAD_Y = -37;

/** 地図の下地を画面の配色（暗い色）に寄せる */
const DARK_STYLES: google.maps.MapTypeStyle[] = [
  { elementType: "geometry", stylers: [{ color: "#1b2530" }] },
  { elementType: "labels.text.fill", stylers: [{ color: "#a9b6c3" }] },
  { elementType: "labels.text.stroke", stylers: [{ color: "#0f161d" }] },
  { featureType: "administrative", elementType: "geometry.stroke", stylers: [{ color: "#41505f" }] },
  { featureType: "poi", stylers: [{ visibility: "off" }] },
  { featureType: "road", elementType: "geometry", stylers: [{ color: "#33414f" }] },
  { featureType: "road.highway", elementType: "geometry", stylers: [{ color: "#566a7d" }] },
  { featureType: "transit.line", elementType: "geometry", stylers: [{ color: "#2b3743" }] },
  { featureType: "water", elementType: "geometry", stylers: [{ color: "#0b1218" }] },
];

/** 押した場所に出す「ここから」「ここまで」の吹き出しの中身 */
function pickButtons(choose: (kind: PlaceKind) => void): HTMLElement {
  const box = document.createElement("div");
  box.className = "flex gap-2 p-1";
  for (const [kind, label] of [["from", "ここから"], ["to", "ここまで"]] as const) {
    const button = document.createElement("button");
    button.type = "button";
    button.textContent = label;
    button.className = "h-11 whitespace-nowrap rounded-lg px-4 text-sm font-bold text-[#10202e]";
    button.style.backgroundColor = PIN[kind].color;
    button.addEventListener("click", () => choose(kind));
    box.append(button);
  }
  return box;
}

/** 出発地と目的地を選ぶ地図。押すと吹き出しが出て、ピンはドラッグでも動かせる */
export default function DriveMap({ apiKey, from, to, polyline, onPick }: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [map, setMap] = useState<google.maps.Map | null>(null);
  const [failed, setFailed] = useState(false);
  const pickRef = useRef(onPick);
  useEffect(() => {
    pickRef.current = onPick;
  }, [onPick]);

  useEffect(() => {
    let cancelled = false;
    const offAuth = onMapsAuthFailure(() => setFailed(true));
    loadGoogleMaps(apiKey)
      .then(() => {
        if (cancelled || !boxRef.current) return;
        const created = new google.maps.Map(boxRef.current, {
          ...INITIAL,
          styles: DARK_STYLES,
          backgroundColor: "#1b2530",
          clickableIcons: false,
          mapTypeControl: false,
          streetViewControl: false,
          fullscreenControl: false,
          cameraControl: false,
          zoomControl: true,
          // スマホは 1 本指で動かす（地図の外でページを送れる）。PC はホイールでページが止まらないようにする
          gestureHandling: window.matchMedia("(pointer: coarse)").matches ? "greedy" : "cooperative",
        });
        const bubble = new google.maps.InfoWindow({ headerDisabled: true, minWidth: 220 });
        created.addListener("click", (e: google.maps.MapMouseEvent) => {
          if (!e.latLng) return;
          const location = e.latLng.toJSON();
          bubble.setContent(
            pickButtons((kind) => {
              bubble.close();
              pickRef.current(kind, location);
            })
          );
          bubble.setPosition(location);
          bubble.open({ map: created });
        });
        setMap(created);
      })
      .catch((e: unknown) => {
        console.error("地図を表示できませんでした:", e);
        if (!cancelled) setFailed(true);
      });
    return () => {
      cancelled = true;
      offAuth();
    };
  }, [apiKey]);

  // ピン
  useEffect(() => {
    if (!map) return;
    const markers = (["from", "to"] as const).flatMap((kind) => {
      const position = kind === "from" ? from : to;
      if (!position) return [];
      // AdvancedMarkerElement は地図 ID の発行が要り、下地の色も変えられなくなるので、従来の Marker を使う
      const marker = new google.maps.Marker({
        map,
        position,
        draggable: true,
        title: kind === "from" ? "出発地" : "目的地",
        label: { text: PIN[kind].text, color: "#10202e", fontSize: "13px", fontWeight: "700" },
        icon: {
          path: PIN_PATH,
          anchor: new google.maps.Point(0, 0),
          labelOrigin: new google.maps.Point(0, PIN_HEAD_Y),
          fillColor: PIN[kind].color,
          fillOpacity: 1,
          strokeColor: "#ffffff",
          strokeWeight: 1.5,
        },
      });
      marker.addListener("dragend", (e: google.maps.MapMouseEvent) => {
        if (e.latLng) pickRef.current(kind, e.latLng.toJSON());
      });
      return [marker];
    });
    return () => markers.forEach((marker) => marker.setMap(null));
  }, [map, from, to]);

  // 経路の線。引いたら全体が入るように寄せる。まだ無ければ、両方の地点がそろったときだけ寄せる
  useEffect(() => {
    if (!map) return;
    const path = polyline ? google.maps.geometry.encoding.decodePath(polyline) : [];
    const points = path.length > 0 ? path : from && to ? [from, to] : [];
    if (points.length > 0) {
      const bounds = new google.maps.LatLngBounds();
      points.forEach((point) => bounds.extend(point));
      // ピンは地点から上に伸びるので、上の余白を広めに取る
      map.fitBounds(bounds, { top: 68, right: 40, bottom: 32, left: 40 });
    } else {
      const only = from ?? to;
      if (only && !map.getBounds()?.contains(only)) map.panTo(only);
    }
    if (path.length === 0) return;
    const line = new google.maps.Polyline({ map, path, strokeColor: "#38a1ff", strokeWeight: 5, clickable: false });
    return () => line.setMap(null);
  }, [map, from, to, polyline]);

  if (failed) {
    return <p className="rounded-xl border border-line bg-ground px-4 py-6 text-center text-sm text-sub">地図を表示できませんでした。下の欄に地名を入れて選べます。</p>;
  }
  return (
    <div className="relative overflow-hidden rounded-xl border border-line">
      <div ref={boxRef} role="region" aria-label="出発地と目的地を選ぶ地図" className="h-[320px] w-full bg-surface-2 sm:h-[380px]" />
      {!map && <p className="pointer-events-none absolute inset-0 grid place-items-center text-sm text-sub">地図を読み込んでいます…</p>}
    </div>
  );
}
