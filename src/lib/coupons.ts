import { createHash } from "crypto";

/*
 * Discount codes typed at checkout. A code takes a percent off the whole
 * order, and each person can use it once — a person is their email, kept as a
 * hash so no address sits in the store.
 *
 * Checkout only checks the code; it isn't used up until the order is paid
 * (the order's webhook marks it, see app/api/webhooks/square), so an
 * abandoned checkout leaves it free.
 */

export type Coupon = { code: string; percent: number };

export const COUPONS: Coupon[] = [{ code: "THANKYOU30", percent: 30 }];

export function findCoupon(code: string): Coupon | null {
  const wanted = code.trim().toUpperCase();
  return COUPONS.find((c) => c.code === wanted) ?? null;
}

/*
 * One key per inbox: case, "+tag" and (for gmail) dots don't make a new
 * person. null when it isn't an email.
 */
export function emailKey(email: string): string | null {
  const m = email
    .trim()
    .toLowerCase()
    .match(/^([^@\s]+)@([^@\s]+\.[^@\s]+)$/);
  if (!m) return null;
  let [, local, domain] = m;
  local = local.split("+")[0];
  if (domain === "googlemail.com") domain = "gmail.com";
  if (domain === "gmail.com") local = local.replace(/\./g, "");
  if (!local) return null;
  return createHash("sha256").update(`${local}@${domain}`).digest("hex");
}

/* where used codes are remembered (Redis in production) */
export interface CouponStore {
  hasUsed(code: string, key: string): Promise<boolean>;
  markUsed(code: string, key: string): Promise<void>;
}

/* the ad hoc discount Square puts on the order */
export const couponDiscount = (c: Coupon) => ({
  uid: c.code.toLowerCase(),
  name: c.code,
  percentage: String(c.percent),
  scope: "ORDER" as const,
});

export type CouponResult =
  | {
      ok: true;
      percent: number;
      discount: ReturnType<typeof couponDiscount>;
      /* goes on the order so the paid webhook knows what to mark used */
      metadata: { couponCode: string; couponKey: string };
    }
  | { ok: false; status: 400 | 409 | 503; error: string };

export async function applyCoupon(
  input: { code: string; email: string },
  store: CouponStore,
): Promise<CouponResult> {
  const coupon = findCoupon(input.code);
  if (!coupon) {
    return { ok: false, status: 400, error: "that code isn't right" };
  }
  const key = emailKey(input.email);
  if (!key) {
    return { ok: false, status: 400, error: "that email doesn't look right" };
  }
  try {
    if (await store.hasUsed(coupon.code, key)) {
      return {
        ok: false,
        status: 409,
        error: "that code has already been used with this email",
      };
    }
  } catch (err) {
    // can't tell whether it's been used, so don't hand out the discount
    console.error("[coupons] store error:", err);
    return {
      ok: false,
      status: 503,
      error: "codes aren't working right now — try again in a bit",
    };
  }
  return {
    ok: true,
    percent: coupon.percent,
    discount: couponDiscount(coupon),
    metadata: { couponCode: coupon.code, couponKey: key },
  };
}

/* the code a paid order used up, from its state and metadata */
export function paidCoupon(
  state: string | undefined,
  metadata: Record<string, string> | undefined,
): { code: string; key: string } | null {
  if (state !== "COMPLETED") return null;
  const code = metadata?.couponCode;
  const key = metadata?.couponKey;
  return code && key ? { code, key } : null;
}
