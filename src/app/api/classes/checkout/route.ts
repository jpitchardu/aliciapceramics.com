import { NextResponse } from "next/server";
import { z } from "zod";
import { track } from "@vercel/analytics/server";
import { squareClient } from "@/lib/square";
import { SOFT_HOLD } from "@/lib/holds";
import { getClass, hasSquare } from "@/lib/classes-square";
import { isSoldOut, parsePicks, shortDay, first, total } from "@/lib/classes";
import { drinkLabel, menuFor, parseDrinks } from "@/lib/drinks";
import { giftApplied, lookupCode, normalizeCode } from "@/lib/gift-codes";

/*
 * Books seats in a class: re-reads the class from Square (price, pieces and
 * seats left are never taken from the browser — seats in other unpaid
 * checkouts are already counted out) and hands back a Square payment link.
 * Stock isn't touched here: the unpaid order holds the seats (a soft hold,
 * see lib/holds) and Square marks them sold itself once it's paid.
 *
 * With a gift code (lib/gift-codes), the gift comes off the order as a
 * discount. If something is still left to pay, it's a payment link as usual;
 * if the gift covers it all, there's nothing for square checkout to take, so
 * the order is made and paid here at $0 and the seats are booked at once —
 * which is why a covered booking asks for a name and email on the site.
 */

const requestSchema = z.object({
  id: z.string().min(1).max(64),
  /* one entry per seat: the piece's modifier id, or null when it's set */
  pieces: z.array(z.string().max(64).nullable()).min(1).max(20),
  /* one drink per seat, as in the link — collab classes with a menu */
  drinks: z.string().max(2000).optional(),
  /* a gift code from the card, if they have one */
  giftCode: z.string().max(40).optional(),
  /* who's coming — only asked for when a gift covers the whole booking */
  contact: z
    .object({
      name: z.string().trim().min(1).max(80),
      email: z.email(),
    })
    .optional(),
});

const fail = (reason: string) =>
  track("class_checkout_failed", { reason }).catch(() => {});

export async function POST(req: Request) {
  const parsed = requestSchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "invalid request" }, { status: 400 });
  }
  if (!hasSquare()) {
    // the sample classes can't be bought
    return NextResponse.json({ preview: true }, { status: 409 });
  }

  const e = await getClass(parsed.data.id);
  if (!e || !e.variationId) {
    await fail("not_found");
    return NextResponse.json({ error: "class not found" }, { status: 404 });
  }
  if (isSoldOut(e)) {
    await fail("sold_out");
    return NextResponse.json({ error: "sold out" }, { status: 409 });
  }
  const picks = parsePicks(e, parsed.data.pieces);
  if (!picks) {
    await fail("bad_picks");
    return NextResponse.json(
      { error: "those seats or pieces aren't available", left: e.left },
      { status: 409 },
    );
  }

  // a class with a drink menu needs one drink per seat, every choice on it
  const menu = menuFor(e);
  const drinks = menu
    ? parseDrinks(menu, parsed.data.drinks, picks.length)
    : null;
  if (menu && !drinks) {
    await fail("bad_drinks");
    return NextResponse.json(
      { error: "pick a drink for every seat" },
      { status: 400 },
    );
  }

  const locationId = process.env.SQUARE_LOCATION_ID;
  if (!locationId) {
    await fail("not_configured");
    return NextResponse.json({ error: "not configured" }, { status: 500 });
  }
  const seats = picks.length;

  // seats making the same piece share a line; square prices each line from
  // the catalog, base ticket plus the piece's modifier
  const byPiece = new Map<string | null, number>();
  for (const p of picks) byPiece.set(p, (byPiece.get(p) ?? 0) + 1);
  const when = e.sessions.map((s) => shortDay(s.date)).join(" & ");

  // with drinks, each seat gets its own line so its drink reads on the
  // order — the drink is included, so it adds nothing to the price
  const seatLines =
    menu && drinks
      ? picks.map((piece, i) => ({
          catalogObjectId: e.variationId,
          quantity: "1",
          modifiers: piece ? [{ catalogObjectId: piece }] : undefined,
          note: `${when} · ${drinkLabel(menu, drinks[i])}`.slice(0, 500),
        }))
      : [...byPiece].map(([piece, quantity]) => ({
          catalogObjectId: e.variationId,
          quantity: String(quantity),
          modifiers: piece ? [{ catalogObjectId: piece }] : undefined,
          note: when,
        }));

  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  // a gift code: checked again here, never trusted from the page
  let gift: { code: string; cents: number } | null = null;
  if (parsed.data.giftCode) {
    const code = normalizeCode(parsed.data.giftCode);
    if (!code) {
      await fail("gift_bad_code");
      return NextResponse.json({ error: "gift_code" }, { status: 400 });
    }
    try {
      const found = await lookupCode(squareClient, locationId, code);
      if (found.status !== "ok") {
        await fail(`gift_${found.status}`);
        return NextResponse.json(
          { error: "gift_code", reason: found.status },
          { status: 409 },
        );
      }
      gift = {
        code,
        cents: giftApplied(
          found.gift.amount,
          Math.round(total(e, picks) * 100),
        ),
      };
    } catch (err) {
      console.error("[classes] gift code lookup failed:", err);
      await fail("gift_lookup_error");
      return NextResponse.json({ error: "checkout failed" }, { status: 502 });
    }
  }
  const giftDiscount = gift
    ? [
        {
          uid: "gift",
          name: `gift ${gift.code}`,
          amountMoney: { amount: BigInt(gift.cents), currency: "USD" as const },
          scope: "ORDER" as const,
        },
      ]
    : undefined;
  const dueCents = Math.round(total(e, picks) * 100) - (gift?.cents ?? 0);

  // the gift covers it all: book here, no square checkout
  if (gift && dueCents <= 0) {
    const contact = parsed.data.contact;
    if (!contact) {
      return NextResponse.json({ needContact: true }, { status: 400 });
    }
    try {
      const customerId = await findOrCreateCustomer(contact);
      const { order } = await squareClient.orders.create({
        idempotencyKey: crypto.randomUUID(),
        order: {
          locationId,
          customerId,
          referenceId: `class ${shortDay(first(e).date)}`.slice(0, 40),
          ticketName: `${contact.name} · gift`.slice(0, 30),
          lineItems: seatLines.map((l) => ({
            ...l,
            note: `${l.note} · ${contact.name}`.slice(0, 500),
          })),
          discounts: giftDiscount,
          metadata: { giftCode: gift.code, bookedBy: contact.email },
        },
      });
      if (!order?.id) throw new Error("no order returned");
      await squareClient.orders.pay({
        orderId: order.id,
        idempotencyKey: crypto.randomUUID(),
        orderVersion: order.version,
        paymentIds: [],
      });
      await track("class_booked_with_gift", { seats }).catch(() => {});
      return NextResponse.json({
        booked: true,
        url: `/classes/${e.id}/booked`,
      });
    } catch (err) {
      console.error("[classes] gift booking error:", err);
      await fail("gift_booking_error");
      return NextResponse.json({ error: "checkout failed" }, { status: 502 });
    }
  }

  try {
    const { paymentLink } = await squareClient.checkout.paymentLinks.create({
      idempotencyKey: crypto.randomUUID(),
      order: {
        locationId,
        referenceId: `class ${shortDay(first(e).date)}`.slice(0, 40),
        lineItems: seatLines,
        discounts: giftDiscount,
        // the unpaid order is the hold (see lib/holds): counted against
        // seats left for HOLD_MINUTES; square sells them itself once paid
        metadata: {
          ...SOFT_HOLD,
          variationIds: e.variationId,
          variationQuantities: String(seats),
          ...(gift ? { giftCode: gift.code } : {}),
        },
      },
      checkoutOptions: {
        redirectUrl: `${siteUrl}/classes/${e.id}/booked`,
        askForShippingAddress: false,
      },
    });
    if (!paymentLink?.url) throw new Error("no checkout url returned");
    await track("class_checkout_link_created", { seats }).catch(() => {});
    return NextResponse.json({ url: paymentLink.url });
  } catch (err) {
    console.error("[classes] square checkout error:", err);
    await fail("link_error");
    return NextResponse.json({ error: "checkout failed" }, { status: 502 });
  }
}

/* the person booking with a gift, found by email in Square or made */
async function findOrCreateCustomer(c: {
  name: string;
  email: string;
}): Promise<string | undefined> {
  const email = c.email.trim().toLowerCase();
  const { customers = [] } = await squareClient.customers.search({
    query: { filter: { emailAddress: { exact: email } } },
    limit: BigInt(1),
  });
  if (customers[0]?.id) return customers[0].id;
  const [givenName, ...rest] = c.name.trim().split(/\s+/);
  const { customer } = await squareClient.customers.create({
    idempotencyKey: crypto.randomUUID(),
    emailAddress: email,
    givenName,
    familyName: rest.join(" ") || undefined,
    note: "booked a class with a gift code",
  });
  return customer?.id;
}
