import { squareClient } from "@/lib/square";
import { hasSquare } from "@/lib/classes-square";
import { parseGiftMetadata, type GiftCard } from "@/lib/gifts";

/*
 * A gift read back off its Square order, for the card page and the card
 * picture. The order id is the key: it comes back from square in the
 * redirect after paying, and nobody can guess one.
 */

/* the sample the preview shows, without square */
export const SAMPLE_GIFT: GiftCard = {
  kind: "painting",
  mug: "handle",
  to: "marisol",
  from: "daniel",
  note: "for every mug of mine you've walked off with. make your own now. merry christmas — d",
  code: "AP-7K2M-CRAY",
  amount: 50,
};

export type FoundGift =
  | { state: "card"; g: GiftCard }
  | { state: "pending" }
  | { state: "missing" };

export async function readGiftOrder(
  orderId: string | undefined,
): Promise<FoundGift> {
  if (!hasSquare()) return { state: "card", g: SAMPLE_GIFT };
  if (!orderId) return { state: "missing" };
  try {
    const { order } = await squareClient.orders.get({ orderId });
    const g = parseGiftMetadata(
      order?.metadata as Record<string, string> | undefined,
    );
    if (!order || !g) return { state: "missing" };
    // a payment-link order sits in DRAFT until it's paid
    if (order.state === "DRAFT") return { state: "pending" };
    return { state: "card", g };
  } catch (err) {
    console.error("[gifts] couldn't read the order:", err);
    return { state: "missing" };
  }
}
