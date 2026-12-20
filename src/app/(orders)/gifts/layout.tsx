import type { Metadata } from "next";
import { OrderHeader } from "../_components/OrderHeader";
import { OrderFooter } from "../_components/OrderFooter";
import "../orders.css";
import "../classes/classes.css";
import "./gifts.css";
import { hasSquare } from "@/lib/classes-square";

export const metadata: Metadata = {
  title: "gift a class — alicia p. ceramics",
  description:
    "give someone a class at the studio in dallas. they pick the date.",
};

export default function GiftsLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <div className="ws-page">
      <OrderHeader label="gifts" />
      {!hasSquare() && (
        <p className="cl-preview">
          preview — square isn&apos;t connected here, so nothing is charged.
        </p>
      )}
      <main>{children}</main>
      <OrderFooter label="gift a class" />
    </div>
  );
}
