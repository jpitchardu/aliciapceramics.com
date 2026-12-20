"use client";

import { FillButton } from "../../_components/atoms";

/* the browser's print dialog — "save as pdf" lives there too */
export function PrintButton() {
  return (
    <FillButton type="button" onClick={() => window.print()}>
      print the card
    </FillButton>
  );
}
