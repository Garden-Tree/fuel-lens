import type { DriveCostDeps } from "./handler";
import { driveCostKeys } from "./keys";
import { createDriveCostLimiters, type DriveCostLimiters } from "./limits";

let limiters: DriveCostLimiters | undefined;

/** app/api/drive-cost/* のルートが渡す実物の依存。環境変数は最初のリクエストで読む */
export function driveCostDeps(): DriveCostDeps {
  limiters ??= createDriveCostLimiters({
    UPSTASH_REDIS_REST_URL: process.env.UPSTASH_REDIS_REST_URL,
    UPSTASH_REDIS_REST_TOKEN: process.env.UPSTASH_REDIS_REST_TOKEN,
    KV_REST_API_URL: process.env.KV_REST_API_URL,
    KV_REST_API_TOKEN: process.env.KV_REST_API_TOKEN,
    RATE_LIMIT_KEY_SECRET: process.env.RATE_LIMIT_KEY_SECRET,
    TRIAL_COOKIE_SECRET: process.env.TRIAL_COOKIE_SECRET,
  });
  return { keys: driveCostKeys(), limiters, appUrl: process.env.NEXT_PUBLIC_APP_URL, fetch, now: Date.now, log: (...args) => console.warn(...args) };
}
