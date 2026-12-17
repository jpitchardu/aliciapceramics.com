import { describe, expect, it } from "vitest";
import {
  SAMPLE_EVENTS,
  defaultPiece,
  featuredClass,
  fromPrice,
  hasUpgrades,
  parsePicks,
  pickedDates,
  total,
  type ClassEvent,
} from "@/lib/classes";
import {
  mapClass,
  parseCutoff,
  parseDay,
  todayInDallas,
} from "@/lib/classes-square";

const wheel = SAMPLE_EVENTS.find((e) => e.id === "an-evening-at-the-wheel")!;
const glaze = SAMPLE_EVENTS.find((e) => e.id === "glaze-night")!;

describe("class pricing", () => {
  it("adds each seat's piece upgrade to the base ticket", () => {
    expect(total(wheel, ["sample-cup", "sample-mug", "sample-vase"])).toBe(
      95 + 103 + 110,
    );
    expect(total(glaze, [null, null])).toBe(80);
  });

  it("starts from the included piece", () => {
    expect(defaultPiece(wheel)).toBe("sample-cup");
    expect(fromPrice(wheel)).toBe(95);
    expect(hasUpgrades(wheel)).toBe(true);
    expect(defaultPiece(glaze)).toBeNull();
    expect(hasUpgrades(glaze)).toBe(false);
  });

  it("only takes pieces this class offers, one per seat, up to what's left", () => {
    expect(parsePicks(wheel, ["sample-mug", "sample-cup"])).toEqual([
      "sample-mug",
      "sample-cup",
    ]);
    expect(parsePicks(wheel, ["sample-mug", ""])).toBeNull();
    expect(parsePicks(wheel, ["sample-bud-vase"])).toBeNull();
    expect(
      parsePicks(wheel, Array(wheel.left + 1).fill("sample-cup")),
    ).toBeNull();
    expect(parsePicks(glaze, [null, null])).toEqual([null, null]);
    expect(parsePicks(glaze, ["sample-cup"])).toBeNull();
    expect(parsePicks(glaze, [])).toBeNull();
  });
});

describe("reading classes from square", () => {
  it("reads the dates alicia is likely to type", () => {
    expect(parseDay("2026-11-19")).toBe("2026-11-19");
    expect(parseDay("11/19/2026")).toBe("2026-11-19");
    expect(parseDay("11/19/26")).toBe("2026-11-19");
    expect(parseDay("Nov 19 2026")).toBe("2026-11-19");
    expect(parseDay("november 19, 2026")).toBe("2026-11-19");
    expect(parseDay("2026-02-30")).toBeNull();
    expect(parseDay("soon")).toBeNull();
    expect(parseDay("")).toBeNull();
  });

  it("knows what day it is in dallas", () => {
    // 3am UTC is still the evening before in dallas
    expect(todayInDallas(new Date("2026-11-20T03:00:00Z"))).toBe("2026-11-19");
  });

  const attr = (name: string, value: string) => ({
    [`Square:${name}`]: { name, stringValue: value },
  });
  const item = (attrs: Record<string, unknown>, extra = {}) => ({
    type: "ITEM",
    id: "CLASS1",
    itemData: {
      name: "An evening at the wheel",
      descriptionPlaintext: "we start with a wedged ball of clay.",
      imageIds: ["IMG1"],
      modifierListInfo: [{ modifierListId: "PIECES", enabled: true }],
      variations: [
        {
          id: "SEAT",
          itemVariationData: { priceMoney: { amount: BigInt(9500) } },
        },
      ],
      ...extra,
    },
    customAttributeValues: attrs,
  });
  const related = new Map<string, any>([
    [
      "IMG1",
      { id: "IMG1", type: "IMAGE", imageData: { url: "https://x/img.jpg" } },
    ],
    [
      "PIECES",
      {
        id: "PIECES",
        type: "MODIFIER_LIST",
        modifierListData: {
          modifiers: [
            {
              id: "CUP",
              modifierData: {
                name: "a cup",
                priceMoney: { amount: BigInt(0) },
              },
            },
            {
              id: "MUG",
              modifierData: {
                name: "a mug",
                priceMoney: { amount: BigInt(800) },
              },
            },
          ],
        },
      },
    ],
  ]);
  const counts = new Map([["SEAT", 4]]);

  it("maps a dated item to a class with its pieces, seats and price", () => {
    const e = mapClass(
      item({
        ...attr("class date", "11/19/2026"),
        ...attr("class time", "6:30 – 9 pm"),
        ...attr("total seats", "6"),
        ...attr("collab with", "poppy & fern @poppyandfern"),
      }),
      related,
      counts,
      "2026-10-15",
    ) as ClassEvent;
    expect(e).toMatchObject({
      id: "CLASS1",
      variationId: "SEAT",
      title: "An evening at the wheel",
      price: 95,
      seats: 6,
      left: 4,
      photo: "https://x/img.jpg",
      sessions: [{ date: "2026-11-19", time: "6:30 – 9 pm" }],
      pieces: [
        { id: "CUP", name: "a cup", extra: 0 },
        { id: "MUG", name: "a mug", extra: 8 },
      ],
      collab: { with: "poppy & fern", handle: "poppyandfern" },
    });
  });

  it("carries a second session", () => {
    const e = mapClass(
      item({
        ...attr("class date", "2026-12-03"),
        ...attr("class time", "6:30 – 9 pm"),
        ...attr("second date", "2026-12-10"),
      }),
      related,
      counts,
      "2026-10-15",
    )!;
    expect(e.sessions.map((s) => s.date)).toEqual(["2026-12-03", "2026-12-10"]);
    expect(e.sessions[1].time).toBe("6:30 – 9 pm");
  });

  it("leaves out undated, past and archived items", () => {
    expect(mapClass(item({}), related, counts, "2026-10-15")).toBeNull();
    expect(
      mapClass(
        item(attr("class date", "2026-10-01")),
        related,
        counts,
        "2026-10-15",
      ),
    ).toBeNull();
    expect(
      mapClass(
        item(attr("class date", "2026-11-19"), { isArchived: true }),
        related,
        counts,
        "2026-10-15",
      ),
    ).toBeNull();
  });

  describe("a late cutoff", () => {
    const late = (piece = "a cup") =>
      item({
        ...attr("class date", "12/11/2026"),
        ...attr("late cutoff", "12/9/2026 12 pm"),
        ...attr("late piece", piece),
      });
    // noon in dallas on dec 9 is 18:00 UTC (central standard time)
    const before = new Date("2026-12-09T17:59:00Z");
    const after = new Date("2026-12-09T18:00:00Z");

    it("reads the cutoff as dallas time, daylight saving or not", () => {
      expect(parseCutoff("12/9/2026 12 pm")?.toISOString()).toBe(
        "2026-12-09T18:00:00.000Z",
      );
      expect(parseCutoff("2026-07-01 9:30am")?.toISOString()).toBe(
        "2026-07-01T14:30:00.000Z",
      );
      expect(parseCutoff("12/9/2026 12 am")?.toISOString()).toBe(
        "2026-12-09T06:00:00.000Z",
      );
      expect(parseCutoff("12/9/2026")?.toISOString()).toBe(
        "2026-12-09T06:00:00.000Z",
      );
      expect(parseCutoff("")).toBeNull();
      expect(parseCutoff("someday 12 pm")).toBeNull();
      expect(parseCutoff("12/9/2026 13 pm")).toBeNull();
    });

    it("keeps every piece before the cutoff", () => {
      const e = mapClass(late(), related, counts, "2026-12-01", before)!;
      expect(e.pieces.map((p) => p.id)).toEqual(["CUP", "MUG"]);
      expect(e.pieceNote).toBeUndefined();
    });

    it("leaves only the late piece from the cutoff on, and says so", () => {
      const e = mapClass(late(), related, counts, "2026-12-01", after)!;
      expect(e.pieces.map((p) => p.id)).toEqual(["CUP"]);
      expect(e.pieceNote).toBe(
        "after wed, dec 9 at 12 pm, only a cup is available.",
      );
      // a booking for the upgrade is turned away
      expect(parsePicks(e, ["MUG"])).toBeNull();
      expect(parsePicks(e, ["CUP"])).toEqual(["CUP"]);
    });

    it("takes the cutoff from the code when Square has none", () => {
      const glazeCafe = {
        ...item(attr("class date", "12/11/2026")),
        id: "AIIUGMKGQGD6LZ453WZYPLAP",
      };
      const related2 = new Map(related);
      related2.set("PIECES", {
        id: "PIECES",
        type: "MODIFIER_LIST",
        modifierListData: {
          modifiers: [
            {
              id: "C",
              modifierData: {
                name: "a 10 oz cup",
                priceMoney: { amount: BigInt(0) },
              },
            },
            {
              id: "D",
              modifierData: {
                name: "a 10 oz dimpled cup",
                priceMoney: { amount: BigInt(0) },
              },
            },
            {
              id: "M",
              modifierData: {
                name: "a 10 oz mug with a handle",
                priceMoney: { amount: BigInt(500) },
              },
            },
          ],
        },
      });
      const early = mapClass(
        glazeCafe,
        related2,
        counts,
        "2026-12-01",
        before,
      )!;
      expect(early.pieces.map((p) => p.id)).toEqual(["C", "D", "M"]);
      const lateOne = mapClass(
        glazeCafe,
        related2,
        counts,
        "2026-12-01",
        after,
      )!;
      expect(lateOne.pieces.map((p) => p.id)).toEqual(["C"]);
    });

    it("matches the late piece loosely, else takes the first piece", () => {
      const named = mapClass(
        late("  A  Mug "),
        related,
        counts,
        "2026-12-01",
        after,
      )!;
      expect(named.pieces.map((p) => p.id)).toEqual(["MUG"]);
      const unknown = mapClass(
        late("a bowl"),
        related,
        counts,
        "2026-12-01",
        after,
      )!;
      expect(unknown.pieces.map((p) => p.id)).toEqual(["CUP"]);
    });
  });

  it("is a set-piece class when no modifier list is switched on", () => {
    const e = mapClass(
      item(attr("class date", "2026-11-19"), { modifierListInfo: [] }),
      related,
      new Map(),
      "2026-10-15",
    )!;
    expect(e.pieces).toEqual([]);
    expect(e.left).toBe(0);
  });
});

describe("the home page's class", () => {
  it("is the soonest class with seats", () => {
    expect(featuredClass(SAMPLE_EVENTS)?.id).toBe("glaze-night");
  });

  it("skips sold-out classes", () => {
    const full = SAMPLE_EVENTS.map((e) =>
      e.id === "glaze-night" ? { ...e, left: 0 } : e,
    );
    expect(featuredClass(full)?.id).toBe("create-your-own-mug");
  });

  it("is nothing when there's nothing to book", () => {
    expect(featuredClass([])).toBeNull();
    expect(
      featuredClass(SAMPLE_EVENTS.map((e) => ({ ...e, left: 0 }))),
    ).toBeNull();
  });
});

describe("pickedDates", () => {
  const today = "2026-12-17";
  const d = (date: string, part = "") => ({ date, part });

  it("labels each date the way alicia reads them, soonest first", () => {
    expect(
      pickedDates([d("2027-01-09"), d("2026-12-26", "evening"), d("")], today),
    ).toEqual([
      { date: "2026-12-26", label: "sat dec 26 · evening" },
      { date: "2027-01-09", label: "sat jan 9" },
    ]);
  });

  it("drops blanks, repeats, dates that have passed, and anything not a date", () => {
    expect(
      pickedDates(
        [
          d("2026-12-26", "morning"),
          d("2026-12-26", "evening"),
          d("2026-12-01"),
          d("tomorrow"),
        ],
        today,
      ),
    ).toEqual([{ date: "2026-12-26", label: "sat dec 26 · morning" }]);
  });

  it("ignores a time of day it doesn't know", () => {
    expect(pickedDates([d("2026-12-26", "midnight")], today)).toEqual([
      { date: "2026-12-26", label: "sat dec 26" },
    ]);
  });

  it("lets today count", () => {
    expect(pickedDates([d(today)], today)).toEqual([
      { date: today, label: "thu dec 17" },
    ]);
  });

  it("keeps at most three", () => {
    expect(
      pickedDates(
        ["2026-12-20", "2026-12-21", "2026-12-22", "2026-12-23"].map((x) =>
          d(x),
        ),
        today,
      ),
    ).toHaveLength(3);
  });

  it("rejects a day that doesn't exist", () => {
    expect(pickedDates([d("2026-02-31")], today)).toEqual([]);
  });
});
