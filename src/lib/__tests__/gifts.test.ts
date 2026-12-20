import { describe, expect, it } from "vitest";
import {
  giftLabel,
  giftMetadata,
  giftOrderNote,
  giftPrice,
  giftSchema,
  makeCode,
  parseGiftMetadata,
} from "@/lib/gifts";

const painting = {
  kind: "painting" as const,
  mug: "handle" as const,
  to: "marisol",
  from: "daniel",
  note: "make your own now",
};

describe("gift prices", () => {
  it("prices a building class at $55", () => {
    expect(giftPrice("building")).toBe(55);
  });
  it("adds the piece to a painting class", () => {
    expect(giftPrice("painting", "cup10")).toBe(45);
    expect(giftPrice("painting", "dimple")).toBe(45);
    expect(giftPrice("painting", "handle")).toBe(50);
    expect(giftPrice("painting", "sippy")).toBe(53);
  });
  it("labels the gift", () => {
    expect(giftLabel("painting", "handle")).toBe(
      "a painting class + a mug with a handle",
    );
    expect(giftLabel("building")).toBe("a building class");
  });
});

describe("gift schema", () => {
  it("needs a piece for a painting class", () => {
    expect(giftSchema.safeParse({ ...painting, mug: undefined }).success).toBe(
      false,
    );
  });
  it("refuses a piece on a building class", () => {
    expect(
      giftSchema.safeParse({ ...painting, kind: "building" }).success,
    ).toBe(false);
  });
  it("needs both names", () => {
    expect(giftSchema.safeParse({ ...painting, to: "  " }).success).toBe(false);
    expect(giftSchema.safeParse({ ...painting, from: "" }).success).toBe(false);
  });
  it("caps the note", () => {
    expect(
      giftSchema.safeParse({ ...painting, note: "x".repeat(241) }).success,
    ).toBe(false);
  });
});

describe("gift codes", () => {
  it("makes AP-XXXX-XXXX without look-alike characters", () => {
    for (let i = 0; i < 200; i++) {
      expect(makeCode()).toMatch(/^AP-[A-HJKMNP-Z2-9]{4}-[A-HJKMNP-Z2-9]{4}$/);
    }
  });
  it("is deterministic for given bytes", () => {
    const bytes = () => new Uint8Array([0, 1, 2, 3, 4, 5, 6, 7]);
    expect(makeCode(bytes)).toBe("AP-ABCD-EFGH");
  });
});

describe("gift metadata", () => {
  const g = giftSchema.parse(painting);
  it("round-trips through the order metadata", () => {
    const meta = giftMetadata(g, "AP-7K2M-CLAY");
    expect(Object.keys(meta).length).toBeLessThanOrEqual(10);
    for (const v of Object.values(meta)) expect(v.length).toBeLessThan(256);
    expect(parseGiftMetadata(meta)).toEqual({
      ...g,
      code: "AP-7K2M-CLAY",
      amount: 50,
    });
  });
  it("ignores orders that aren't gifts", () => {
    expect(parseGiftMetadata({ hold: "soft" })).toBeNull();
    expect(parseGiftMetadata(undefined)).toBeNull();
  });
  it("keeps the note square shows under 500 characters", () => {
    const long = giftSchema.parse({ ...painting, note: "y".repeat(240) });
    expect(giftOrderNote(long, "AP-7K2M-CLAY").length).toBeLessThanOrEqual(500);
    expect(giftOrderNote(g, "AP-7K2M-CLAY")).toContain("AP-7K2M-CLAY");
  });
});
