import { Redis } from "@upstash/redis";
import type { CouponStore } from "@/lib/coupons";

/*
 * Used codes live in Upstash Redis, one key per code and person. Needs
 * UPSTASH_REDIS_REST_URL and UPSTASH_REDIS_REST_TOKEN; without them every
 * call throws, so codes are refused rather than handed out unchecked.
 */
const keyOf = (code: string, key: string) => `coupon:${code}:${key}`;

export function redisCouponStore(redis: Redis = Redis.fromEnv()): CouponStore {
  return {
    hasUsed: async (code, key) => (await redis.exists(keyOf(code, key))) === 1,
    markUsed: async (code, key) => {
      await redis.set(keyOf(code, key), new Date().toISOString());
    },
  };
}
