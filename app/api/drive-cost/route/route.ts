import { driveCostDeps } from "@/lib/server/driveCost/deps";
import { handleRoute } from "@/lib/server/driveCost/handler";

/** 仕様は lib/server/driveCost/handler.ts */
export function POST(req: Request) {
  return handleRoute(req, driveCostDeps());
}
