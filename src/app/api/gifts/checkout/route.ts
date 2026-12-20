import { NextResponse } from "next/server";
import { track } from "@vercel/analytics/server";
import { squareClient } from "@/lib/square";
import { hasSquare } from "@/lib/classes-square";
import {
  giftLabel,
  giftMetadata,
  giftOrderNote,
  giftPrice,
  giftSchema,
  makeCode,
} from "@/lib/gifts";

/*
 * Buys a gifted class: prices it here (never from the browser), makes the
 * code, and hands back a Square payment link. The code and everything the
 * card needs ride on the order's metadata, and the redirect after paying
 * carries the order id so the card page can read them back.
 *
 * Square only knows the order id once the link exists, so the link is made
 * first and its redirect pointed at the card after.
 */

const fail = (reason: string) =>
  track("gift_checkout_failed", { reason }).catch(() => {});

export async function POST(req: Request) {
  const parsed = giftSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json(
      { error: parsed.error.issues[0]?.message ?? "invalid request" },
      { status: 400 },
    );
  }
  if (!hasSquare()) {
    return NextResponse.json({ preview: true }, { status: 409 });
  }
  const locationId = process.env.SQUARE_LOCATION_ID;
  if (!locationId) {
    await fail("not_configured");
    return NextResponse.json({ error: "not configured" }, { status: 500 });
  }

  const g = parsed.data;
  const code = makeCode();
  const price = giftPrice(g.kind, g.mug);
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  try {
    const { paymentLink } = await squareClient.checkout.paymentLinks.create({
      idempotencyKey: crypto.randomUUID(),
      order: {
        locationId,
        referenceId: `gift ${code}`,
        lineItems: [
          {
            name: `gift · ${giftLabel(g.kind, g.mug)}`,
            quantity: "1",
            basePriceMoney: { amount: BigInt(price * 100), currency: "USD" },
            note: giftOrderNote(g, code),
          },
        ],
        metadata: giftMetadata(g, code),
      },
      checkoutOptions: {
        // replaced below once the order id is known
        redirectUrl: `${siteUrl}/gifts/card`,
        askForShippingAddress: false,
      },
    });
    if (!paymentLink?.url || !paymentLink.id) {
      throw new Error("no checkout url returned");
    }

    if (paymentLink.orderId) {
      try {
        await squareClient.checkout.paymentLinks.update({
          id: paymentLink.id,
          paymentLink: {
            version: paymentLink.version,
            checkoutOptions: {
              redirectUrl: `${siteUrl}/gifts/card?order=${encodeURIComponent(paymentLink.orderId)}`,
              askForShippingAddress: false,
            },
          },
        });
      } catch (err) {
        // the gift still works — the card page without an order says so
        console.error("[gifts] couldn't point the redirect at the card:", err);
        await fail("redirect_update");
      }
    }

    await track("gift_checkout_link_created", { kind: g.kind }).catch(() => {});
    return NextResponse.json({ url: paymentLink.url });
  } catch (err) {
    console.error("[gifts] square checkout error:", err);
    await fail("link_error");
    return NextResponse.json({ error: "checkout failed" }, { status: 502 });
  }
}
