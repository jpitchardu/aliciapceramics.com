"use client";

import { FormEvent, ReactNode, useState } from "react";
import {
  GIFT_KINDS,
  GIFT_MUGS,
  NAME_MAX,
  NOTE_MAX,
  giftPrice,
  kindOf,
  mugOf,
  type GiftKindId,
  type GiftMugId,
} from "@/lib/gifts";
import { money } from "@/lib/classes";
import { Field, FillButton, SmallLabel } from "../../_components/atoms";
import { SquareNote } from "../../classes/_components/bits";

const legend = { fontSize: 19, fontWeight: 700 } as const;

function Section({
  n,
  title,
  children,
}: {
  n: number;
  title: string;
  children: ReactNode;
}) {
  return (
    <div
      style={{
        margin: n === 1 ? 0 : "34px 0 0",
        padding: n === 1 ? 0 : "24px 0 0",
        borderTop: n === 1 ? "none" : "1px solid var(--rule-strong)",
      }}
    >
      <fieldset style={{ border: "none", margin: 0, padding: 0, minWidth: 0 }}>
        <legend style={{ padding: 0, ...legend }}>
          {n}. {title}
        </legend>
        <div style={{ marginTop: 14 }}>{children}</div>
      </fieldset>
    </div>
  );
}

function Radio({
  name,
  value,
  checked,
  onChange,
  children,
}: {
  name: string;
  value: string;
  checked: boolean;
  onChange: () => void;
  children: ReactNode;
}) {
  return (
    <label className="gf-radio">
      <input
        type="radio"
        name={name}
        value={value}
        checked={checked}
        onChange={onChange}
      />
      <span className="gf-ring" aria-hidden />
      <span style={{ minWidth: 0 }}>{children}</span>
    </label>
  );
}

export function GiftForm() {
  const [kind, setKind] = useState<GiftKindId>("painting");
  const [mug, setMug] = useState<GiftMugId>("cup10");
  const [to, setTo] = useState("");
  const [from, setFrom] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [tried, setTried] = useState(false);
  const [status, setStatus] = useState("");

  const painting = kind === "painting";
  const price = giftPrice(kind, painting ? mug : undefined);
  const missingTo = !to.trim();
  const missingFrom = !from.trim();

  async function submit(ev: FormEvent) {
    ev.preventDefault();
    setTried(true);
    if (missingTo || missingFrom) return;
    setBusy(true);
    setStatus("");
    try {
      const res = await fetch("/api/gifts/checkout", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          kind,
          mug: painting ? mug : undefined,
          to,
          from,
          note,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.url) {
        window.location.href = data.url;
        return;
      }
      setStatus(
        data.preview
          ? "this is the preview — square isn't connected here, so nothing was charged."
          : res.status === 400 && data.error
            ? data.error
            : "something went wrong reaching square — give it another try in a moment.",
      );
    } catch {
      setStatus(
        "something went wrong reaching square — give it another try in a moment.",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="gf-form" onSubmit={submit} noValidate>
      <Section n={1} title="the class">
        <div role="radiogroup" aria-label="the class">
          {GIFT_KINDS.map((k, i) => (
            <div
              key={k.id}
              style={{
                padding: "16px 0",
                borderTop: i === 0 ? "none" : "1px solid var(--rule-soft)",
              }}
            >
              <Radio
                name="kind"
                value={k.id}
                checked={kind === k.id}
                onChange={() => setKind(k.id)}
              >
                <span
                  style={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "baseline",
                    gap: 14,
                  }}
                >
                  <span
                    style={{
                      fontSize: 18,
                      fontWeight: kind === k.id ? 700 : 400,
                    }}
                  >
                    {k.title}
                  </span>
                  <span style={{ fontSize: 18, whiteSpace: "nowrap" }}>
                    {k.id === "painting" ? "from " : ""}
                    {money(k.price)}
                  </span>
                </span>
                <span
                  style={{
                    display: "block",
                    marginTop: 5,
                    fontSize: 14,
                    color: "var(--ink-soft)",
                    lineHeight: 1.5,
                  }}
                >
                  {k.blurb}
                </span>
              </Radio>
              {k.id === "painting" && painting && (
                <fieldset
                  style={{
                    margin: "14px 0 0 32px",
                    padding: "14px 16px",
                    border: "none",
                    background: "var(--paper)",
                    boxShadow: "inset 0 0 0 1px var(--rule-strong)",
                    minWidth: 0,
                  }}
                >
                  <legend
                    style={{ padding: 0, float: "left", marginBottom: 10 }}
                  >
                    <SmallLabel color="var(--ink-soft)">
                      the piece to paint
                    </SmallLabel>
                  </legend>
                  <div className="gf-mugs" style={{ clear: "both" }}>
                    {GIFT_MUGS.map((m) => (
                      <Radio
                        key={m.id}
                        name="mug"
                        value={m.id}
                        checked={mug === m.id}
                        onChange={() => setMug(m.id)}
                      >
                        <span
                          style={{
                            display: "flex",
                            justifyContent: "space-between",
                            gap: 10,
                            fontSize: 15,
                            fontWeight: mug === m.id ? 700 : 400,
                          }}
                        >
                          <span>{m.title}</span>
                          <span
                            style={{
                              color: "var(--ink-soft)",
                              fontWeight: 400,
                            }}
                          >
                            {m.add ? `+ ${money(m.add)}` : "included"}
                          </span>
                        </span>
                      </Radio>
                    ))}
                  </div>
                </fieldset>
              )}
            </div>
          ))}
          <div
            style={{
              padding: "16px 0 0",
              borderTop: "1px solid var(--rule-soft)",
              display: "flex",
              justifyContent: "space-between",
              alignItems: "baseline",
              gap: 14,
              color: "var(--ink-soft)",
            }}
          >
            <span style={{ fontSize: 18, paddingLeft: 32 }}>sessions</span>
            <SmallLabel color="var(--ink-soft)">coming soon</SmallLabel>
          </div>
        </div>
        <p
          style={{
            margin: "16px 0 0",
            padding: "12px 14px",
            border: "1px dashed var(--rule-strong)",
            fontSize: 13,
            color: "var(--ink-soft)",
            lineHeight: 1.55,
          }}
        >
          no dates to pick — they choose the day later. their code is worth
          exactly what you paid, so it covers that class whenever they book it.
        </p>
      </Section>

      <Section n={2} title="who it's for">
        <div style={{ display: "grid", gap: 22 }}>
          <Field
            label="their first name"
            value={to}
            onChange={setTo}
            maxLength={NAME_MAX}
            autoComplete="off"
            error={tried && missingTo ? "who's it for?" : undefined}
          />
          <Field
            label="your name, as it'll read on the card"
            value={from}
            onChange={setFrom}
            maxLength={NAME_MAX}
            autoComplete="given-name"
            error={tried && missingFrom ? "and who's it from?" : undefined}
          />
        </div>
      </Section>

      <Section n={3} title="a note from you">
        <Field
          label="it goes on the card — optional"
          value={note}
          onChange={setNote}
          multiline
          maxLength={NOTE_MAX}
        />
        <div
          aria-live="polite"
          style={{
            marginTop: 6,
            fontSize: 12,
            color: "var(--ink-soft)",
            textAlign: "right",
          }}
        >
          {note.length} of {NOTE_MAX}
        </div>
      </Section>

      <div
        style={{
          marginTop: 32,
          paddingTop: 18,
          borderTop: "1px solid var(--rule-strong)",
        }}
      >
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            padding: "6px 0",
            fontSize: 16,
          }}
        >
          <span>{kindOf(kind).title}</span>
          <span>{money(kindOf(kind).price)}</span>
        </div>
        {painting && (
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              padding: "6px 0",
              fontSize: 15,
              color: "var(--ink-soft)",
            }}
          >
            <span>a {mugOf(mug).title}</span>
            <span>
              {mugOf(mug).add ? `+ ${money(mugOf(mug).add)}` : "included"}
            </span>
          </div>
        )}
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "baseline",
            padding: "10px 0 0",
            marginTop: 4,
            borderTop: "1px solid var(--rule-soft)",
          }}
        >
          <span style={{ fontSize: 16, fontWeight: 700 }}>the gift</span>
          <span style={{ fontSize: 26, fontWeight: 700 }}>{money(price)}</span>
        </div>
        <FillButton
          type="submit"
          disabled={busy}
          style={{ marginTop: 20, width: "100%" }}
        >
          {busy ? "opening square…" : "continue to square →"}
        </FillButton>
        <SquareNote style={{ marginTop: 14 }} />
        <p
          role="status"
          style={{
            margin: "12px 0 0",
            minHeight: 20,
            fontSize: 13,
            lineHeight: 1.5,
            color: "var(--ink-soft)",
          }}
        >
          {status}
        </p>
      </div>
    </form>
  );
}
