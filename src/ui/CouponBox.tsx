"use client";

import { useState } from "react";

export type AppliedCoupon = { code: string; email: string };

const input = {
  display: "block",
  width: "100%",
  fontFamily: "var(--serif)",
  fontSize: 15,
  color: "var(--ink)",
  background: "transparent",
  border: "none",
  borderBottom: "1px solid rgba(36,35,34,0.25)",
  padding: "8px 0",
  outline: "none",
} as const;

/*
 * "have a code?" — asks the server whether the code works for this email
 * before checkout, then hands the pair up so checkout can send it. The server
 * checks again at checkout; this is only so the buyer sees the discount first.
 */
export function CouponBox({
  total,
  onChange,
}: {
  /* the order total in dollars, when there's one to show the discount on */
  total?: number;
  onChange: (coupon: AppliedCoupon | null) => void;
}) {
  const [open, setOpen] = useState(false);
  const [code, setCode] = useState("");
  const [email, setEmail] = useState("");
  const [busy, setBusy] = useState(false);
  const [percent, setPercent] = useState<number | null>(null);
  const [error, setError] = useState("");

  function edit(setter: (v: string) => void, v: string) {
    setter(v);
    if (percent !== null) {
      setPercent(null);
      onChange(null);
    }
    setError("");
  }

  async function apply() {
    setBusy(true);
    setError("");
    try {
      const res = await fetch("/api/coupon/check", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, email }),
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && typeof data.percent === "number") {
        setPercent(data.percent);
        onChange({ code, email });
      } else {
        setError(data.error ?? "something went wrong. please try again.");
      }
    } catch {
      setError("something went wrong. please try again.");
    } finally {
      setBusy(false);
    }
  }

  if (!open) {
    return (
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          marginTop: 20,
          background: "none",
          border: "none",
          padding: 0,
          fontFamily: "var(--serif)",
          fontSize: 14,
          color: "var(--ink-soft)",
          textDecoration: "underline",
          cursor: "pointer",
        }}
      >
        have a code?
      </button>
    );
  }

  const off =
    percent !== null && total !== undefined
      ? Math.round(total * (100 - percent)) / 100
      : null;

  return (
    <div style={{ marginTop: 20 }}>
      <input
        aria-label="code"
        placeholder="code"
        value={code}
        onChange={(e) => edit(setCode, e.target.value)}
        style={input}
      />
      <input
        aria-label="your email"
        placeholder="your email (one use per person)"
        type="email"
        inputMode="email"
        autoComplete="email"
        value={email}
        onChange={(e) => edit(setEmail, e.target.value)}
        style={{ ...input, marginTop: 8 }}
      />
      <button
        type="button"
        onClick={apply}
        disabled={busy || !code.trim() || !email.trim()}
        style={{
          marginTop: 12,
          background: "none",
          border: "1px solid rgba(36,35,34,0.4)",
          padding: "6px 14px",
          fontFamily: "var(--serif)",
          fontSize: 14,
          color: "var(--ink)",
          cursor: "pointer",
        }}
      >
        {busy ? "checking…" : "apply"}
      </button>
      <p
        role="status"
        style={{
          marginTop: 10,
          minHeight: 20,
          fontFamily: "var(--serif)",
          fontSize: 13,
          color: error ? "var(--topaze)" : "var(--ink-soft)",
        }}
      >
        {error ||
          (percent !== null
            ? `${percent}% off${off !== null ? ` — $${off} at checkout` : " — taken off at checkout"}`
            : "")}
      </p>
    </div>
  );
}
