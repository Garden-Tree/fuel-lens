/**
 * /api/drive-cost/* の回数の上限。Google の無料枠（1 か月に Routes Pro 5,000 回、ほかは 10,000 回）に収まるように、
 * サイト全体の 1 日の回数と、IP ごとの回数の両方で止める。
 * 外部ストア（Upstash Redis）があればそこで数え、無い・落ちているときはインスタンスのメモリで数える。
 * メモリでは全体の回数を正しく数えられないので、Google Cloud 側の 1 日の割り当ても必ず下げておく（docs/operations.md）。
 */
import { MAX_RATE_LIMIT_KEYS, createRateLimiter, type RateLimitConsumer } from "../analyze/rateLimit";
import { createRedisRateLimiter, redisRateLimitConfigFrom, type RedisRateLimitEnv } from "../analyze/redisRateLimit";

export type DriveCostApi = "places" | "place" | "point" | "route";

const MINUTE = 60 * 1000;
const DAY = 24 * 60 * MINUTE;

/** サイト全体の 1 日の上限。31 日続いても無料枠を超えない */
export const DAILY_LIMITS: Record<DriveCostApi, number> = { places: 300, place: 300, point: 300, route: 150 };
/** 1 人が全体の上限を使い切らないための、IP ごとの上限 */
export const IP_PER_MINUTE = 40;
export const IP_ROUTES_PER_DAY = 20;

export type DriveCostLimiters = {
  ipMinute: RateLimitConsumer;
  ipRouteDay: RateLimitConsumer;
  daily: Record<DriveCostApi, RateLimitConsumer>;
};

export function createDriveCostLimiters(env: RedisRateLimitEnv, options: { fetch?: typeof fetch; now?: () => number } = {}): DriveCostLimiters {
  const config = redisRateLimitConfigFrom(env);
  const create = (bucket: string, windowMs: number, max: number): RateLimitConsumer => {
    const fallback = createRateLimiter({ windowMs, max, maxKeys: MAX_RATE_LIMIT_KEYS, now: options.now });
    return config ? createRedisRateLimiter({ ...options, config, bucket: `drive-${bucket}`, windowMs, max, fallback }) : fallback;
  };
  const daily = (api: DriveCostApi) => create(`day-${api}`, DAY, DAILY_LIMITS[api]);
  return {
    ipMinute: create("ip-minute", MINUTE, IP_PER_MINUTE),
    ipRouteDay: create("ip-route-day", DAY, IP_ROUTES_PER_DAY),
    daily: { places: daily("places"), place: daily("place"), point: daily("point"), route: daily("route") },
  };
}
