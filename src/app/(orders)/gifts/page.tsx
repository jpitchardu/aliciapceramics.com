import { Photo } from "@/ui/Photo";
import { Label } from "../classes/_components/bits";
import { GiftForm } from "./_components/GiftForm";

/*
 * Gift a class: the giver picks building or painting (and the piece to
 * paint), writes a note, pays at square, and prints a card with a code.
 * The person it's for books any class with the code at checkout.
 */
export default function GiftsPage() {
  return (
    <div className="cl-wrap">
      <div className="gf-grid">
        <div className="gf-intro">
          <Label color="var(--ink-soft)">gift a class</Label>
          <h1
            className="gf-title"
            style={{
              margin: "14px 0 0",
              fontWeight: 700,
              letterSpacing: "-0.025em",
              lineHeight: 1.05,
            }}
          >
            give the gift of a creative night.
          </h1>
          <p
            style={{
              margin: "18px 0 0",
              fontSize: 17,
              color: "var(--ink-soft)",
              lineHeight: 1.65,
              maxWidth: 470,
            }}
          >
            a ceramics class at my studio in dallas — building or painting, with
            everything they need. they&apos;ll go home with something they made
            themselves.
          </p>
          <div style={{ marginTop: 26 }}>
            <Photo
              src="/assets/class-glazing.jpg"
              ratio="4 / 3"
              sizes="(min-width: 1024px) 480px, 100vw"
            />
          </div>
          <ol style={{ listStyle: "none", margin: "26px 0 0", padding: 0 }}>
            {[
              [
                "you choose, and write a note",
                "a building class or a painting class.",
              ],
              [
                "you print the card",
                "it's ready as soon as you've paid, with their code on the back.",
              ],
              [
                "they book with the code",
                "they pick a class on the site and enter the code at checkout — it pays for their seat.",
              ],
            ].map(([title, body], i) => (
              <li
                key={title}
                style={{
                  display: "grid",
                  gridTemplateColumns: "28px minmax(0, 1fr)",
                  gap: 14,
                  padding: "14px 0",
                  borderTop: "1px solid var(--rule-soft)",
                }}
              >
                <span
                  aria-hidden
                  style={{ fontSize: 24, fontWeight: 700, lineHeight: 1 }}
                >
                  {i + 1}
                </span>
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{title}</div>
                  <div
                    style={{
                      marginTop: 4,
                      fontSize: 14,
                      color: "var(--ink-soft)",
                      lineHeight: 1.55,
                    }}
                  >
                    {body}
                  </div>
                </div>
              </li>
            ))}
          </ol>
          <p
            style={{
              margin: "16px 0 0",
              fontSize: 13,
              color: "var(--ink-soft)",
              lineHeight: 1.6,
            }}
          >
            a gift can&apos;t be refunded, but it can be passed on to someone
            else — just let me know.
          </p>
        </div>
        <GiftForm />
      </div>
    </div>
  );
}
