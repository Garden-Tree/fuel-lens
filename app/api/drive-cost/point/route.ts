import { driveCostDeps } from "@/lib/server/driveCost/deps";
import { handlePoint } from "@/lib/server/driveCost/handler";

/** 仕様は lib/server/driveCost/handler.ts */
export function POST(req: Request) {
  return handlePoint(req, driveCostDeps());
}
