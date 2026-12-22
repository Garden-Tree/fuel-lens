import type { MetadataRoute } from "next";
import { getSiteUrl } from "@/lib/siteUrl";
import { DRIVE_COST_PATH } from "@/lib/driveCost";
import { ROUTES, routePath } from "@/lib/routeGasCostPage";
import { driveCostKeys } from "@/lib/server/driveCost/keys";

export default function sitemap(): MetadataRoute.Sitemap {
  const base = getSiteUrl();
  return [
    { url: `${base}/`, changeFrequency: "monthly", priority: 1 },
    { url: `${base}/calc`, changeFrequency: "monthly", priority: 0.9 },
    { url: `${base}/gas-cost`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/warikan`, changeFrequency: "monthly", priority: 0.8 },
    ...(driveCostKeys() ? [{ url: `${base}${DRIVE_COST_PATH}`, changeFrequency: "monthly" as const, priority: 0.8 }] : []),
    { url: `${base}/route-gas-cost`, changeFrequency: "monthly", priority: 0.8 },
    ...ROUTES.map((r) => ({ url: `${base}${routePath(r)}`, changeFrequency: "monthly" as const, priority: 0.7 })),
    { url: `${base}/annual-gas-cost`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/fuel-convert`, changeFrequency: "monthly", priority: 0.8 },
    { url: `${base}/expense`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/fuelio`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/fuel-log`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/fuel-log-excel`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/app`, changeFrequency: "monthly", priority: 0.7 },
    { url: `${base}/privacy`, changeFrequency: "yearly", priority: 0.3 },
    { url: `${base}/terms`, changeFrequency: "yearly", priority: 0.3 },
  ];
}
