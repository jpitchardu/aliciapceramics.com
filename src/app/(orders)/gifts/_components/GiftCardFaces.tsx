import Image from "next/image";
import { SITE } from "@/lib/config";
import { kindOf, mugOf, type GiftCard } from "@/lib/gifts";
import { money } from "@/lib/classes";

/*
 * The printable card: two 5 × 7 in faces. Sizes are in cqw (a hundredth of
 * the face's width) so the card reads the same on a phone, a laptop and
 * paper. On paper each face gets a page of its own (see gifts.css).
 */

const label = {
  fontFamily: "var(--serif)",
  fontSize: "2.6cqw",
  letterSpacing: "0.22em",
  textTransform: "uppercase",
  color: "var(--ink-soft)",
} as const;

export function GiftCardFront({ g }: { g: GiftCard }) {
  return (
    <section className="gc-face" aria-label="the front of the card">
      <div className="gc-inner">
        <div style={{ textAlign: "center" }}>
          <Image
            src="/assets/logo-sm.png"
            alt="alicia p. ceramics"
            width={420}
            height={231}
            style={{
              width: "52%",
              height: "auto",
              display: "block",
              margin: "0 auto",
            }}
            priority
          />
        </div>
        <div
          style={{
            marginTop: "6cqw",
            flex: 1,
            position: "relative",
            overflow: "hidden",
          }}
        >
          <Image
            src="/assets/gift-card-table.jpg"
            alt="people painting pieces around a long table at the studio"
            fill
            sizes="(max-width: 640px) 90vw, 480px"
            style={{ objectFit: "cover" }}
          />
        </div>
        <div style={{ marginTop: "6cqw", textAlign: "center" }}>
          <div style={{ ...label, letterSpacing: "0.5em" }}>a gift</div>
          <div
            style={{
              marginTop: "2.5cqw",
              fontSize: "7.4cqw",
              fontWeight: 700,
              letterSpacing: "-0.02em",
              lineHeight: 1.05,
            }}
          >
            a class at the studio
          </div>
          <div
            style={{
              marginTop: "2cqw",
              fontFamily: "var(--hand)",
              fontSize: "10cqw",
              lineHeight: 1.1,
            }}
          >
            for {g.to}
          </div>
        </div>
      </div>
    </section>
  );
}

export function GiftCardBack({ g }: { g: GiftCard }) {
  const k = kindOf(g.kind);
  return (
    <section className="gc-face" aria-label="the back of the card">
      <div className="gc-inner" style={{ paddingTop: "10cqw" }}>
        <div style={label}>from {g.from}</div>
        {g.note && (
          <p
            style={{
              margin: "3cqw 0 0",
              fontFamily: "var(--hand)",
              fontSize: "6cqw",
              lineHeight: 1.25,
              overflowWrap: "anywhere",
            }}
          >
            {g.note}
          </p>
        )}

        <div
          style={{
            marginTop: "auto",
            paddingTop: "5cqw",
            borderTop: "1px solid var(--rule-strong)",
          }}
        >
          <div style={{ ...label, fontSize: "2.3cqw" }}>this is</div>
          <div
            style={{ marginTop: "1.5cqw", fontSize: "4.6cqw", fontWeight: 700 }}
          >
            {k.title}
          </div>
          {g.kind === "painting" && g.mug && (
            <div
              style={{
                marginTop: "0.8cqw",
                fontSize: "3cqw",
                color: "var(--ink-soft)",
              }}
            >
              painting a {mugOf(g.mug).title}
            </div>
          )}

          <div style={{ ...label, fontSize: "2.3cqw", marginTop: "4.5cqw" }}>
            your code
          </div>
          <div
            style={{
              display: "inline-block",
              marginTop: "2cqw",
              padding: "2cqw 3cqw",
              border: "1px solid var(--ink)",
              fontSize: "5cqw",
              fontWeight: 700,
              letterSpacing: "0.16em",
            }}
          >
            {g.code}
          </div>

          <div
            style={{
              marginTop: "5cqw",
              paddingTop: "3.5cqw",
              borderTop: "1px solid var(--rule-soft)",
            }}
          >
            <div style={{ ...label, fontSize: "2.3cqw", color: "var(--ink)" }}>
              to use it
            </div>
            <ol
              style={{
                margin: "2cqw 0 0",
                paddingLeft: "4.5cqw",
                listStyleType: "decimal",
                fontSize: "3.1cqw",
                lineHeight: 1.6,
              }}
            >
              <li>pick a class at aliciapceramics.com/classes</li>
              <li>enter your code when you book — it pays for your seat</li>
            </ol>
            <p
              style={{
                margin: "2cqw 0 0",
                fontSize: "2.6cqw",
                color: "var(--ink-soft)",
                lineHeight: 1.5,
              }}
            >
              worth {money(g.amount)} · no expiry — use it whenever there&apos;s
              a date you like.
            </p>
          </div>
          <div
            style={{
              marginTop: "3cqw",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "flex-end",
              gap: "3cqw",
            }}
          >
            <span style={{ fontSize: "2.4cqw", color: "var(--ink-soft)" }}>
              {SITE.studio.address}
            </span>
            <span
              style={{
                fontFamily: "var(--hand)",
                fontSize: "7cqw",
                color: "var(--ink-soft)",
                lineHeight: 1,
                flexShrink: 0,
              }}
            >
              — a.
            </span>
          </div>
        </div>
      </div>
    </section>
  );
}
