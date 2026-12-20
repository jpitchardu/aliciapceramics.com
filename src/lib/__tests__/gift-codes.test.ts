import { describe, expect, it } from "vitest";
import type { Order } from "square";
import { giftApplied, judgeCode, normalizeCode } from "@/lib/gift-codes";
import { giftMetadata, giftSchema } from "@/lib/gifts";

const gift = giftSchema.parse({
  kind: "painting",
  mug: "handle",
  to: "marisol",
  from: "daniel",
});
const CODE = "AP-7K2M-CRAY";
const giftOrder = (state: Order["state"], code = CODE): Order => ({
  id: `gift-${state}`,
  locationId: "L",
  state,
  metadata: giftMetadata(gift, code),
});
const classOrder = (state: Order["state"], code = CODE): Order => ({
  id: `class-${state}`,
  locationId: "L",
  state,
  metadata: { hold: "soft", giftCode: code },
});

describe("normalizeCode", () => {
  it("accepts the code however it's typed", () => {
    expect(normalizeCode("AP-7K2M-CRAY")).toBe(CODE);
    expect(normalizeCode("ap 7k2m cray")).toBe(CODE);
    expect(normalizeCode("7K2MCRAY")).toBe(CODE);
  });
  it("refuses anything else", () => {
    expect(normalizeCode("")).toBeNull();
    expect(normalizeCode("AP-7K2M-CLA")).toBeNull();
    // 0, O, 1, I and L are never in a code
    expect(normalizeCode("AP-0K2M-CLAY")).toBeNull();
    expect(normalizeCode("little-cute-mugs")).toBeNull();
  });
});

describe("judgeCode", () => {
  it("finds a paid gift", () => {
    const r = judgeCode(CODE, [giftOrder("OPEN")]);
    expect(r.status).toBe("ok");
    if (r.status === "ok") {
      expect(r.gift.amount).toBe(50);
      expect(r.giftOrderId).toBe("gift-OPEN");
    }
  });
  it("ignores a gift nobody paid for", () => {
    expect(judgeCode(CODE, [giftOrder("DRAFT")]).status).toBe("missing");
  });
  it("says used once a paid booking spent it", () => {
    expect(
      judgeCode(CODE, [classOrder("COMPLETED"), giftOrder("OPEN")]).status,
    ).toBe("used");
  });
  it("doesn't count an unpaid checkout as spending it", () => {
    expect(
      judgeCode(CODE, [classOrder("DRAFT"), giftOrder("OPEN")]).status,
    ).toBe("ok");
  });
  it("doesn't mix up codes", () => {
    expect(judgeCode(CODE, [giftOrder("OPEN", "AP-AAAA-BBBB")]).status).toBe(
      "missing",
    );
    expect(
      judgeCode(CODE, [classOrder("OPEN", "AP-AAAA-BBBB"), giftOrder("OPEN")])
        .status,
    ).toBe("ok");
  });
});

describe("refunds", () => {
  it("turns the code off once the gift is refunded", () => {
    const refund: Order = {
      id: "return-1",
      locationId: "L",
      state: "OPEN",
      returns: [{ sourceOrderId: "gift-OPEN" }],
    };
    expect(judgeCode(CODE, [refund, giftOrder("OPEN")]).status).toBe(
      "refunded",
    );
  });
  it("leaves other gifts alone", () => {
    const refund: Order = {
      id: "return-2",
      locationId: "L",
      state: "OPEN",
      returns: [{ sourceOrderId: "some-other-order" }],
    };
    expect(judgeCode(CODE, [refund, giftOrder("OPEN")]).status).toBe("ok");
  });
});

describe("giftApplied", () => {
  it("takes off up to the gift", () => {
    expect(giftApplied(50, 4500)).toBe(4500);
    expect(giftApplied(50, 5500)).toBe(5000);
    expect(giftApplied(50, 0)).toBe(0);
  });
});
