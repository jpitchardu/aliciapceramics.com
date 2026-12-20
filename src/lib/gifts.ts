import { z } from "zod";

/*
 * Gifting a class. The giver picks a KIND of class, never a date: a building
 * class, or a painting class with the piece to paint. They pay in Square and
 * get a printable card carrying a code worth exactly what they paid. The
 * person it's for picks any date later.
 *
 * There's no gift database yet: everything about a gift lives on its Square
 * order — the metadata (read back by the card page) and the line note (what
 * alicia sees in the Square dashboard). Until the code box on the class page
 * exists, redeeming is by hand: they message alicia their code and she books
 * them.
 *
 * Prices are set here, not taken from the browser. They match the classes:
 * building $55, painting $45 plus the piece (the glaze cafe's upcharges).
 */

export const GIFT_KINDS = [
  {
    id: "building",
    title: "a building class",
    price: 55,
    blurb:
      "a hand-building class — they make something from a ball of clay, and i fire it.",
  },
  {
    id: "painting",
    title: "a painting class",
    price: 45,
    blurb:
      "they paint a bisque piece i've made, and i glaze-fire it. pick the piece below.",
  },
] as const;

export const GIFT_MUGS = [
  { id: "cup10", title: "10 oz cup", add: 0 },
  { id: "dimple", title: "dimpled cup", add: 0 },
  { id: "handle", title: "mug with a handle", add: 5 },
  { id: "sippy", title: "sippy cup", add: 8 },
] as const;

export type GiftKindId = (typeof GIFT_KINDS)[number]["id"];
export type GiftMugId = (typeof GIFT_MUGS)[number]["id"];

export const NOTE_MAX = 240;
export const NAME_MAX = 40;

const kindIds = GIFT_KINDS.map((k) => k.id) as [GiftKindId, ...GiftKindId[]];
const mugIds = GIFT_MUGS.map((m) => m.id) as [GiftMugId, ...GiftMugId[]];

export const giftSchema = z
  .object({
    kind: z.enum(kindIds),
    mug: z.enum(mugIds).optional(),
    to: z.string().trim().min(1, "who's it for?").max(NAME_MAX),
    from: z.string().trim().min(1, "and who's it from?").max(NAME_MAX),
    note: z.string().trim().max(NOTE_MAX).optional().default(""),
  })
  // a painting class always names its piece; a building class never does
  .refine((g) => (g.kind === "painting" ? !!g.mug : !g.mug), {
    message: "pick the piece to paint",
    path: ["mug"],
  });

export type Gift = z.infer<typeof giftSchema>;

export const kindOf = (id: GiftKindId) => GIFT_KINDS.find((k) => k.id === id)!;
export const mugOf = (id: GiftMugId) => GIFT_MUGS.find((m) => m.id === id)!;

/* what the gift costs, in dollars */
export function giftPrice(kind: GiftKindId, mug?: GiftMugId): number {
  return kindOf(kind).price + (kind === "painting" && mug ? mugOf(mug).add : 0);
}

/* "a painting class + a mug with a handle" */
export function giftLabel(kind: GiftKindId, mug?: GiftMugId): string {
  const k = kindOf(kind).title;
  return kind === "painting" && mug ? `${k} + a ${mugOf(mug).title}` : k;
}

/* no 0/O or 1/I/L, so a code read off paper can't be mistyped that way */
const ALPHABET = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";

/* AP-XXXX-XXXX — 8 random characters, about 40 bits */
export function makeCode(
  random: (n: number) => Uint8Array = (n) =>
    crypto.getRandomValues(new Uint8Array(n)),
): string {
  const bytes = random(8);
  const chars = Array.from(bytes, (b) => ALPHABET[b % ALPHABET.length]);
  return `AP-${chars.slice(0, 4).join("")}-${chars.slice(4).join("")}`;
}

/* the order metadata that marks a gift, and everything the card needs.
 * square allows 10 entries of up to 255 characters each */
export function giftMetadata(g: Gift, code: string): Record<string, string> {
  return {
    gift: "1",
    code,
    kind: g.kind,
    ...(g.mug ? { mug: g.mug } : {}),
    to: g.to,
    from: g.from,
    ...(g.note ? { note: g.note } : {}),
    amount: String(giftPrice(g.kind, g.mug)),
  };
}

/* what alicia reads on the order in square — kept under 500 characters */
export function giftOrderNote(g: Gift, code: string): string {
  const parts = [
    `gift code ${code}`,
    `for ${g.to}, from ${g.from}`,
    g.note ? `note: ${g.note}` : "",
  ].filter(Boolean);
  return parts.join(" · ").slice(0, 500);
}

export type GiftCard = Gift & { code: string; amount: number };

/* a gift read back off its order's metadata, or null if it isn't one */
export function parseGiftMetadata(
  meta: Record<string, string> | undefined | null,
): GiftCard | null {
  if (!meta || meta.gift !== "1" || !meta.code) return null;
  const parsed = giftSchema.safeParse({
    kind: meta.kind,
    mug: meta.mug || undefined,
    to: meta.to,
    from: meta.from,
    note: meta.note ?? "",
  });
  if (!parsed.success) return null;
  return {
    ...parsed.data,
    code: meta.code,
    amount: Number(meta.amount) || giftPrice(parsed.data.kind, parsed.data.mug),
  };
}
