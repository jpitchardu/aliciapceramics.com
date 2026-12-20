import { NextResponse } from "next/server";
import { z } from "zod";
import { squareClient } from "@/lib/square";
import { hasSquare } from "@/lib/classes-square";
import { giftLabel } from "@/lib/gifts";
import { lookupCode, normalizeCode } from "@/lib/gift-codes";

/*
 * "have a gift code?" on the class checkout: says what a code is worth, or
 * why it won't work. Checkout checks again before it takes anything off —
 * this is only so the page can show the new total.
 */

const schema = z.object({ code: z.string().max(40) });

export async function POST(req: Request) {
  const parsed = schema.safeParse(await req.json().catch(() => null));
  const code = parsed.success ? normalizeCode(parsed.data.code) : null;
  if (!code) {
    return NextResponse.json(
      {
        error: "that doesn't look like a gift code — check it against the card",
      },
      { status: 400 },
    );
  }
  if (!hasSquare()) {
    return NextResponse.json({ preview: true }, { status: 409 });
  }
  const locationId = process.env.SQUARE_LOCATION_ID;
  if (!locationId) {
    return NextResponse.json({ error: "not configured" }, { status: 500 });
  }
  try {
    const found = await lookupCode(squareClient, locationId, code);
    if (found.status === "used") {
      return NextResponse.json(
        { error: "that code has already been used" },
        { status: 409 },
      );
    }
    if (found.status === "refunded") {
      return NextResponse.json(
        { error: "that gift was refunded, so the code no longer works" },
        { status: 409 },
      );
    }
    if (found.status === "missing") {
      return NextResponse.json(
        { error: "i can't find that code — check it against the card" },
        { status: 404 },
      );
    }
    const g = found.gift;
    return NextResponse.json({
      code,
      amount: g.amount,
      label: giftLabel(g.kind, g.mug),
      from: g.from,
    });
  } catch (err) {
    console.error("[gifts] code lookup failed:", err);
    return NextResponse.json(
      { error: "couldn't check that code just now — try again in a moment" },
      { status: 502 },
    );
  }
}
