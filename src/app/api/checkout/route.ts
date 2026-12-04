import { NextResponse } from "next/server";
import { shopClosedResponse } from "@/lib/gate";
import { squareClient, fetchPieceById } from "@/lib/square";
import type { Currency } from "square";
import { z } from "zod";
import { applyCoupon } from "@/lib/coupons";
import { redisCouponStore } from "@/lib/coupon-store";
import { track as vercelTrack } from "@vercel/analytics/server";

// Never let an analytics hiccup break checkout.
function track(name: string, properties?: Record<string, string | number>) {
  return vercelTrack(name, properties).catch(() => {});
}

function trackFailure(reason: string, extra?: Record<string, string | number>) {
  return track("checkout_failed", { reason, ...extra });
}

const USD = "USD" as Currency;

const CheckoutSchema = z.object({
  items: z
    .array(
      z.object({
        id: z.string().min(1).max(128),
        quantity: z.number().int().min(1).max(10),
      }),
    )
    .min(1)
    .max(20),
  delivery: z.enum(["ship", "pickup"]),
  note: z.string().max(500).optional(),
  pickupSlot: z.string().max(100).optional(),
  coupon: z
    .object({ code: z.string().max(64), email: z.string().max(254) })
    .optional(),
});

export async function POST(req: Request) {
  // a stale cart could otherwise still check out while the shop is closed
  const closed = await shopClosedResponse();
  if (closed) {
    await trackFailure("shop_closed");
    return closed;
  }

  const raw = await req.json();
  const parsed = CheckoutSchema.safeParse(raw);
  if (!parsed.success) {
    await trackFailure("invalid_request");
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }

  const { items, delivery, note, pickupSlot, coupon } = parsed.data;

  await track("checkout_started", {
    itemCount: items.reduce((s, i) => s + i.quantity, 0),
    delivery,
  });

  // Look up authoritative prices server-side — never trust the client
  const pieces = await Promise.all(items.map((i) => fetchPieceById(i.id)));
  if (pieces.some((p) => !p)) {
    await trackFailure("item_not_found");
    return NextResponse.json({ error: "item not found" }, { status: 400 });
  }
  const soldOut = pieces
    .filter(
      (p, idx) => p!.state === "gone" || items[idx].quantity > p!.quantity,
    )
    .map((p) => p!.id);
  if (soldOut.length > 0) {
    await trackFailure("sold_out", { pieceCount: soldOut.length });
    return NextResponse.json(
      { error: "one or more pieces are no longer available", soldOut },
      { status: 409 },
    );
  }

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";
  const locationId = process.env.SQUARE_LOCATION_ID;
  if (!locationId) {
    await trackFailure("store_not_configured");
    return NextResponse.json(
      { error: "store not configured" },
      { status: 500 },
    );
  }

  // checked before any stock moves, so a bad code can't strand a reservation
  let discount;
  if (coupon) {
    let applied;
    try {
      applied = await applyCoupon(coupon, redisCouponStore());
    } catch {
      applied = null;
    }
    if (!applied || !applied.ok) {
      await trackFailure("coupon_rejected");
      return NextResponse.json(
        { error: applied?.error ?? "codes aren't working right now" },
        { status: applied?.status ?? 503 },
      );
    }
    discount = applied;
  }

  // Move the purchased quantity from IN_STOCK to SOLD immediately so
  // concurrent buyers are blocked before Square settles the order — Square
  // rejects the adjustment if the requested quantity isn't actually in stock.
  const stockChanges = pieces
    .map((piece, idx) => ({ piece: piece!, quantity: items[idx].quantity }))
    .filter(({ piece }) => piece.variationId && piece.variationId.length > 0);
  const variationIds = stockChanges.map(({ piece }) => piece.variationId);

  if (stockChanges.length > 0) {
    try {
      await squareClient.inventory.batchCreateChanges({
        idempotencyKey: crypto.randomUUID(),
        changes: stockChanges.map(({ piece, quantity }) => ({
          type: "ADJUSTMENT",
          adjustment: {
            catalogObjectId: piece.variationId,
            locationId,
            fromState: "IN_STOCK",
            toState: "SOLD",
            quantity: String(quantity),
            occurredAt: new Date().toISOString(),
          },
        })),
      });
    } catch (err) {
      console.error("Square inventory reserve error:", err);
      await trackFailure("reserve_error");
      return NextResponse.json(
        { error: "could not reserve items, please try again" },
        { status: 500 },
      );
    }
  }

  const lineItems = pieces.map((piece, idx) => ({
    name: piece!.title,
    quantity: String(items[idx].quantity),
    basePriceMoney: {
      amount: BigInt(Math.round(piece!.price * 100)),
      currency: USD,
    },
  }));

  const orderNote = [
    delivery === "pickup" && pickupSlot ? `pickup: ${pickupSlot}` : "shipping",
    note ? `note: ${note.slice(0, 480)}` : "",
  ]
    .filter(Boolean)
    .join(" · ")
    .slice(0, 40);

  try {
    const response = await squareClient.checkout.paymentLinks.create({
      idempotencyKey: crypto.randomUUID(),
      order: {
        locationId,
        lineItems,
        discounts: discount ? [discount.discount] : undefined,
        referenceId: orderNote || undefined,
        metadata:
          variationIds.length || discount
            ? {
                ...(variationIds.length
                  ? {
                      variationIds: variationIds.join(","),
                      variationQuantities: stockChanges
                        .map(({ quantity }) => quantity)
                        .join(","),
                    }
                  : {}),
                ...discount?.metadata,
              }
            : undefined,
      },
      checkoutOptions: {
        redirectUrl: `${siteUrl}/order-confirmed`,
        askForShippingAddress: delivery === "ship",
      },
    });

    const url = response.paymentLink?.url;
    if (!url) throw new Error("no checkout url returned");

    await track("checkout_link_created", {
      itemCount: items.reduce((s, i) => s + i.quantity, 0),
      total: pieces.reduce(
        (s, p, idx) => s + p!.price * items[idx].quantity,
        0,
      ),
      delivery,
    });

    return NextResponse.json({ url });
  } catch (err) {
    console.error("Square checkout error:", err);
    await trackFailure("checkout_creation_error");
    return NextResponse.json({ error: "checkout failed" }, { status: 500 });
  }
}
