import { describe, expect, it } from "vitest";
import {
  applyCoupon,
  couponDiscount,
  emailKey,
  findCoupon,
  paidCoupon,
  type CouponStore,
} from "@/lib/coupons";

const memory = (used: string[] = []): CouponStore & { used: Set<string> } => {
  const set = new Set(used);
  return {
    used: set,
    hasUsed: async (code, key) => set.has(`${code}:${key}`),
    markUsed: async (code, key) => {
      set.add(`${code}:${key}`);
    },
  };
};

describe("findCoupon", () => {
  it("accepts THANKYOU30 in any case, trimmed", () => {
    expect(findCoupon(" thankyou30 ")?.code).toBe("THANKYOU30");
    expect(findCoupon("ThankYou30")?.percent).toBe(30);
  });

  it("turns away anything else", () => {
    expect(findCoupon("THANKYOU31")).toBeNull();
    expect(findCoupon("")).toBeNull();
  });
});

describe("emailKey", () => {
  it("treats the same inbox written differently as one person", () => {
    const a = emailKey("Jane.Doe@Gmail.com");
    expect(emailKey(" janedoe@gmail.com ")).toBe(a);
    expect(emailKey("janedoe+shop@gmail.com")).toBe(a);
    expect(emailKey("jane.doe@example.com")).not.toBe(
      emailKey("janedoe@example.com"),
    );
  });

  it("never holds the email itself", () => {
    expect(emailKey("jane@example.com")).not.toContain("jane");
  });

  it("rejects things that aren't emails", () => {
    expect(emailKey("nope")).toBeNull();
    expect(emailKey("")).toBeNull();
  });
});

describe("couponDiscount", () => {
  it("is a 30% discount on the whole order", () => {
    expect(couponDiscount(findCoupon("thankyou30")!)).toEqual({
      uid: "thankyou30",
      name: "THANKYOU30",
      percentage: "30",
      scope: "ORDER",
    });
  });
});

describe("applyCoupon", () => {
  it("applies the discount and remembers who it's for on the order", async () => {
    const r = await applyCoupon(
      { code: "thankyou30", email: "jane@example.com" },
      memory(),
    );
    expect(r).toMatchObject({
      ok: true,
      percent: 30,
      discount: { percentage: "30", scope: "ORDER" },
      metadata: { couponCode: "THANKYOU30", couponKey: expect.any(String) },
    });
  });

  it("says no to an unknown code", async () => {
    expect(
      await applyCoupon({ code: "nope", email: "jane@example.com" }, memory()),
    ).toMatchObject({ ok: false, status: 400 });
  });

  it("needs a real email", async () => {
    expect(
      await applyCoupon({ code: "thankyou30", email: "x" }, memory()),
    ).toMatchObject({ ok: false, status: 400 });
  });

  it("says no once that email has used it", async () => {
    const store = memory();
    await store.markUsed("THANKYOU30", emailKey("jane@example.com")!);
    expect(
      await applyCoupon(
        { code: "thankyou30", email: "Jane@Example.com" },
        store,
      ),
    ).toMatchObject({ ok: false, status: 409 });
  });

  it("doesn't use the code up itself — only a paid order does", async () => {
    const store = memory();
    await applyCoupon({ code: "thankyou30", email: "jane@example.com" }, store);
    expect(store.used.size).toBe(0);
  });

  it("says no, rather than letting everyone through, if it can't check", async () => {
    const broken: CouponStore = {
      hasUsed: async () => {
        throw new Error("redis down");
      },
      markUsed: async () => {},
    };
    expect(
      await applyCoupon(
        { code: "thankyou30", email: "jane@example.com" },
        broken,
      ),
    ).toMatchObject({ ok: false, status: 503 });
  });
});

describe("paidCoupon", () => {
  const meta = { couponCode: "THANKYOU30", couponKey: "abc" };

  it("finds the code to use up on a paid order", () => {
    expect(paidCoupon("COMPLETED", meta)).toEqual({
      code: "THANKYOU30",
      key: "abc",
    });
  });

  it("leaves an unpaid or cancelled order's code free", () => {
    expect(paidCoupon("OPEN", meta)).toBeNull();
    expect(paidCoupon("CANCELED", meta)).toBeNull();
  });

  it("ignores orders that never used a code", () => {
    expect(paidCoupon("COMPLETED", { hold: "soft" })).toBeNull();
    expect(paidCoupon("COMPLETED", undefined)).toBeNull();
  });
});
