import Link from "next/link";
import { ChevronRight, MapPin } from "lucide-react";
import { DRIVE_COST_PATH } from "@/lib/driveCost";
import { driveCostKeys } from "@/lib/server/driveCost/keys";

/** 一覧に無い区間を調べたい人を /drive-cost へ案内する。使えないビルドでは出さない */
export default function DriveCostLink() {
  if (!driveCostKeys()) return null;
  return (
    <Link
      href={DRIVE_COST_PATH}
      prefetch={false}
      data-ga-cta="drive_cost"
      className="flex items-center gap-3 rounded-2xl border border-accent/40 bg-surface px-4 py-3 text-sm font-bold text-accent hover:bg-surface-2"
    >
      <MapPin className="h-5 w-5 shrink-0" aria-hidden="true" />
      <span className="flex-1">好きな2地点を地図で選んで計算する</span>
      <ChevronRight className="h-4 w-4 shrink-0" aria-hidden="true" />
    </Link>
  );
}
