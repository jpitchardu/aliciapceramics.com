import type { Order, SquareClient } from "square";
import { parseGiftMetadata, type GiftCard } from "@/lib/gifts";

/*
 * Spending a gift code on a class booking.
 *
 * There's still no gift database: Square is the record. A code is good when
 * there's a PAID gift order carrying it (metadata.gift/code, see lib/gifts)
 * and no PAID class order that already spent it (metadata.giftCode). Both are
 * found in one sweep of the site's paid orders since gifts launched — drafts
 * (unpaid checkouts) are never counted, so an abandoned checkout doesn't burn
 * the code.
 *
 * A refund turns the code off: square records it as a separate return order
 * pointing back at the gift order (returns[].sourceOrderId), found in the
 * same sweep.
 *
 * A code is spent once, on one booking, for up to what was paid for it.
 */

/* nothing older can be a gift — keeps the sweep short */
export const GIFTS_SINCE = "2026-12-19T00:00:00Z";
/* how far the sweep reads before giving up (500 orders a page) */
const MAX_PAGES = 10;

/* "ap 7k2m cray", "AP7K2MCRAY", "ap-7k2m-clay" → "AP-7K2M-CRAY"; else null */
export function normalizeCode(raw: string): string | null {
  const s = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  const body = s.startsWith("AP") ? s.slice(2) : s;
  if (!/^[A-HJKMNP-Z2-9]{8}$/.test(body)) return null;
  return `AP-${body.slice(0, 4)}-${body.slice(4)}`;
}

export type CodeLookup =
  | { status: "ok"; gift: GiftCard; giftOrderId: string }
  | { status: "used" }
  | { status: "refunded" }
  | { status: "missing" };

type Meta = Record<string, string>;
const metaOf = (o: Order) => (o.metadata ?? {}) as Meta;

/* the verdict for one code, given the paid orders the sweep found */
export function judgeCode(code: string, paidOrders: Order[]): CodeLookup {
  let found: { gift: GiftCard; giftOrderId: string } | null = null;
  // every order something was refunded from
  const refunded = new Set(
    paidOrders.flatMap((o) =>
      (o.returns ?? []).map((r) => r.sourceOrderId).filter(Boolean),
    ),
  );
  for (const o of paidOrders) {
    if (o.state === "DRAFT" || o.state === "CANCELED") continue;
    const meta = metaOf(o);
    if (meta.giftCode === code) return { status: "used" };
    const gift = parseGiftMetadata(meta);
    if (gift && gift.code === code && o.id) {
      found = { gift, giftOrderId: o.id };
    }
  }
  if (!found) return { status: "missing" };
  if (refunded.has(found.giftOrderId)) return { status: "refunded" };
  return { status: "ok", ...found };
}

export async function lookupCode(
  client: SquareClient,
  locationId: string,
  code: string,
): Promise<CodeLookup> {
  const paid: Order[] = [];
  let cursor: string | undefined;
  for (let page = 0; page < MAX_PAGES; page++) {
    const res = await client.orders.search({
      locationIds: [locationId],
      cursor,
      limit: 500,
      query: {
        filter: {
          stateFilter: { states: ["OPEN", "COMPLETED"] },
          dateTimeFilter: { createdAt: { startAt: GIFTS_SINCE } },
        },
        sort: { sortField: "CREATED_AT", sortOrder: "DESC" },
      },
    });
    paid.push(...(res.orders ?? []));
    cursor = res.cursor;
    if (!cursor) break;
  }
  return judgeCode(code, paid);
}

/* how much of the gift a booking uses, in cents: up to the booking's total */
export const giftApplied = (giftDollars: number, totalCents: number) =>
  Math.max(0, Math.min(Math.round(giftDollars * 100), totalCents));
