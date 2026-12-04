import { NextResponse } from "next/server";
import { z } from "zod";
import { applyCoupon } from "@/lib/coupons";
import { redisCouponStore } from "@/lib/coupon-store";

/* the cart and class checkout ask this before showing the discount */
const schema = z.object({
  code: z.string().min(1).max(64),
  email: z.string().min(1).max(254),
});

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }
  let store;
  try {
    store = redisCouponStore();
  } catch {
    return NextResponse.json(
      { error: "codes aren't working right now — try again in a bit" },
      { status: 503 },
    );
  }
  const r = await applyCoupon(parsed.data, store);
  if (!r.ok) {
    return NextResponse.json({ error: r.error }, { status: r.status });
  }
  return NextResponse.json({ percent: r.percent });
}
