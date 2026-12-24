/**
 * この端末にある給油記録から、選択中の車両の平均燃費を読む（読み取りだけ）。
 * 公開ページは Clerk・Supabase を載せないので、未ログインなら localStorage の記録、ログイン中なら
 * アプリが最後に同期したキャッシュを使う。どちらも無い・燃費が出せないなら null。
 */
import { createLocalStores } from "./data/localStore";
import { recordScopeOf } from "./data/scope";
import { applyFillChain } from "./fillChain";
import { summarize } from "./stats";
import { readCache, readCacheOwner, recordsCacheKey, vehiclesCacheKey } from "./supabase/cache";
import type { FuelRecord, Vehicle } from "./types";
import { pickSelected, selectedVehicleStorageKey } from "./vehicleSelection";

export type OwnEfficiency = { vehicleName: string; efficiency: number };

export async function readOwnEfficiency(): Promise<OwnEfficiency | null> {
  if (typeof window === "undefined") return null;
  try {
    const owner = readCacheOwner();
    const local = createLocalStores();
    const vehicles = owner ? readCache<Vehicle[]>(vehiclesCacheKey(owner)) : await local.vehicles.list();
    if (!Array.isArray(vehicles) || vehicles.length === 0) return null;
    const id = pickSelected(vehicles, localStorage.getItem(selectedVehicleStorageKey(owner)));
    const vehicle = vehicles.find((v) => v.id === id);
    const records = owner
      ? readCache<FuelRecord[]>(recordsCacheKey(owner, id))
      : await local.records.list(recordScopeOf(id, vehicles[0].id));
    if (!vehicle || !Array.isArray(records)) return null;
    const { avgEfficiency } = summarize(applyFillChain(records, vehicle));
    return avgEfficiency ? { vehicleName: vehicle.name, efficiency: avgEfficiency } : null;
  } catch {
    return null;
  }
}
