import type { Metadata } from "next";
import { track } from "@vercel/analytics/server";
import { Sig } from "@/ui/Sig";
import { SITE } from "@/lib/config";
import { readGiftOrder } from "@/lib/gift-order";
import { Label, QuietLink } from "../../classes/_components/bits";
import { GiftCardBack, GiftCardFront } from "../_components/GiftCardFaces";
import { PrintButton } from "../_components/PrintButton";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "your gift card — alicia p. ceramics",
  // the page shows a gift code: keep it out of search results
  robots: { index: false, follow: false },
};

/* where square sends the giver after paying: the card, ready to print */
export default async function GiftCardPage({
  searchParams,
}: {
  searchParams: Promise<{ order?: string }>;
}) {
  const { order } = await searchParams;
  const found = await readGiftOrder(order);
  await track("gift_card_viewed", { state: found.state }).catch(() => {});

  if (found.state !== "card") {
    return (
      <div
        className="cl-wrap"
        style={{ maxWidth: 560, textAlign: "center", paddingBottom: 10 }}
      >
        <Label>
          {found.state === "pending" ? "almost there" : "your gift"}
        </Label>
        <h1
          className="cl-title-xl"
          style={{
            margin: "16px 0 0",
            fontWeight: 700,
            letterSpacing: "-0.02em",
            lineHeight: 1.08,
          }}
        >
          {found.state === "pending"
            ? "square is still confirming your payment."
            : "i can't find that card."}
        </h1>
        <p
          style={{
            margin: "18px auto 0",
            maxWidth: 420,
            fontSize: 16,
            color: "var(--ink-soft)",
            lineHeight: 1.6,
          }}
        >
          {found.state === "pending"
            ? "it usually takes a few seconds. refresh this page in a moment and the card will be here."
            : `if you've paid, don't worry — message me on instagram, @${SITE.instagram}, and i'll send the card over.`}
        </p>
        {found.state === "pending" && order && (
          <div style={{ marginTop: 28 }}>
            <QuietLink href={`/gifts/card?order=${encodeURIComponent(order)}`}>
              refresh
            </QuietLink>
          </div>
        )}
      </div>
    );
  }

  const g = found.g;
  return (
    <div className="cl-wrap gc-page" style={{ paddingBottom: 10 }}>
      <div
        className="gc-noprint"
        style={{ textAlign: "center", maxWidth: 560, margin: "0 auto" }}
      >
        <Label>paid · thank you, {g.from}</Label>
        <h1
          className="cl-title-xl"
          style={{
            margin: "16px 0 0",
            fontWeight: 700,
            letterSpacing: "-0.02em",
            lineHeight: 1.08,
          }}
        >
          it&apos;s wrapped.
        </h1>
        <p
          style={{
            margin: "16px auto 0",
            maxWidth: 440,
            fontSize: 16,
            color: "var(--ink-soft)",
            lineHeight: 1.6,
          }}
        >
          {g.to}&apos;s card is below — print it, or save it as a pdf from the
          print window. keep this page, or jot down the code: it&apos;s the one
          thing they&apos;ll need.
        </p>
        <div
          style={{
            marginTop: 24,
            display: "flex",
            flexWrap: "wrap",
            gap: "18px 28px",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <PrintButton />
          <a
            href={`/gifts/card/image?download${order ? `&order=${encodeURIComponent(order)}` : ""}`}
            download
            style={{
              fontSize: 11,
              letterSpacing: "0.22em",
              textTransform: "uppercase",
              color: "var(--ink)",
              textDecoration: "none",
              borderBottom: "1px solid var(--ink)",
              paddingBottom: 4,
            }}
          >
            save it as a picture
          </a>
        </div>
        <p
          style={{
            margin: "14px auto 0",
            maxWidth: 400,
            fontSize: 13,
            color: "var(--ink-soft)",
            lineHeight: 1.55,
          }}
        >
          on a phone, the picture is the easy way — save it to your photos, or
          text it to them.
        </p>
      </div>

      <div className="gc-faces" style={{ marginTop: 40 }}>
        <GiftCardFront g={g} />
        <GiftCardBack g={g} />
      </div>

      <div
        className="gc-noprint"
        style={{
          margin: "44px auto 0",
          maxWidth: 560,
          textAlign: "center",
          fontSize: 14,
          color: "var(--ink-soft)",
          lineHeight: 1.6,
        }}
      >
        your receipt comes from square. when {g.to} is ready, they pick a class
        on the site and enter the code at checkout — it pays for their seat.
        <div>
          <Sig size={30} style={{ marginTop: 22 }}>
            — a.
          </Sig>
        </div>
      </div>
    </div>
  );
}
