import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { ImageResponse } from "next/og";
import { SITE } from "@/lib/config";
import { money } from "@/lib/classes";
import { kindOf, mugOf, type GiftCard } from "@/lib/gifts";
import { readGiftOrder } from "@/lib/gift-order";

/*
 * The gift card as one picture — front and back side by side — for when
 * printing isn't an option (a phone, a browser inside another app) or the
 * giver would rather text it. Same order id as the card page.
 *
 * Drawn with next/og, which only knows flexbox: every box with more than one
 * child says display: flex.
 */

export const dynamic = "force-dynamic";

const FACE_W = 700;
const FACE_H = 980;
const PAD = 40;
const W = PAD * 3 + FACE_W * 2;
const H = PAD * 2 + FACE_H;

const INK = "#242322";
const SOFT = "#5C5955";
const PAPER = "#EDE3D0";
const PAPER_2 = "#E1D4BD";
const RULE = "rgba(36,35,34,0.45)";
const RULE_SOFT = "rgba(36,35,34,0.18)";

const root = process.cwd();
const file = (p: string) => readFile(join(root, p));
const dataUri = async (p: string, type: string) =>
  `data:${type};base64,${(await file(p)).toString("base64")}`;

const label = (size = 18, color = SOFT) =>
  ({
    fontSize: size,
    letterSpacing: "0.22em",
    textTransform: "uppercase",
    color,
  }) as const;

function Front({
  g,
  logo,
  photo,
}: {
  g: GiftCard;
  logo: string;
  photo: string;
}) {
  return (
    <div
      style={{
        width: FACE_W,
        height: FACE_H,
        background: PAPER,
        border: `1px solid ${RULE}`,
        padding: 56,
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
      }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={logo} width={300} height={165} alt="" />
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img
        src={photo}
        width={FACE_W - 112}
        height={400}
        alt=""
        style={{ marginTop: 40, objectFit: "cover" }}
      />
      <div style={{ ...label(18), letterSpacing: "0.5em", marginTop: 44 }}>
        a gift
      </div>
      <div style={{ fontSize: 52, color: INK, marginTop: 14 }}>
        a class at the studio
      </div>
      <div
        style={{
          fontFamily: "Hand",
          fontSize: 72,
          color: INK,
          marginTop: 10,
        }}
      >
        {`for ${g.to}`}
      </div>
    </div>
  );
}

function Back({ g }: { g: GiftCard }) {
  const k = kindOf(g.kind);
  return (
    <div
      style={{
        width: FACE_W,
        height: FACE_H,
        background: PAPER,
        border: `1px solid ${RULE}`,
        padding: "70px 56px 56px",
        display: "flex",
        flexDirection: "column",
      }}
    >
      <div style={label(18)}>{`from ${g.from}`}</div>
      {g.note ? (
        <div
          style={{
            fontFamily: "Hand",
            fontSize: 40,
            lineHeight: 1.25,
            color: INK,
            marginTop: 20,
          }}
        >
          {g.note}
        </div>
      ) : null}

      <div
        style={{
          marginTop: "auto",
          paddingTop: 34,
          borderTop: `1px solid ${RULE}`,
          display: "flex",
          flexDirection: "column",
        }}
      >
        <div style={label(16)}>this is</div>
        <div style={{ fontSize: 32, color: INK, marginTop: 10 }}>{k.title}</div>
        {g.kind === "painting" && g.mug ? (
          <div style={{ fontSize: 21, color: SOFT, marginTop: 6 }}>
            {`painting a ${mugOf(g.mug).title}`}
          </div>
        ) : null}

        <div style={{ ...label(16), marginTop: 30 }}>your code</div>
        <div style={{ display: "flex", marginTop: 14 }}>
          <div
            style={{
              border: `1px solid ${INK}`,
              padding: "14px 22px",
              fontSize: 36,
              letterSpacing: "0.16em",
              color: INK,
            }}
          >
            {g.code}
          </div>
        </div>

        <div
          style={{
            marginTop: 34,
            paddingTop: 24,
            borderTop: `1px solid ${RULE_SOFT}`,
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div style={label(16, INK)}>to use it</div>
          <div style={{ fontSize: 22, color: INK, marginTop: 14 }}>
            1. pick a class at aliciapceramics.com/classes
          </div>
          <div style={{ fontSize: 22, color: INK, marginTop: 6 }}>
            2. enter your code when you book — it pays for your seat
          </div>
          <div style={{ fontSize: 18, color: SOFT, marginTop: 14 }}>
            {`worth ${money(g.amount)} · no expiry — use it whenever there's a date you like.`}
          </div>
        </div>

        <div
          style={{
            marginTop: 22,
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-end",
          }}
        >
          <div style={{ fontSize: 16, color: SOFT }}>{SITE.studio.address}</div>
          <div style={{ fontFamily: "Hand", fontSize: 48, color: SOFT }}>
            — a.
          </div>
        </div>
      </div>
    </div>
  );
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  const found = await readGiftOrder(url.searchParams.get("order") ?? undefined);
  if (found.state !== "card") {
    return new Response("not found", { status: 404 });
  }
  const g = found.g;

  const [serif, hand, logo, photo] = await Promise.all([
    file("assets/fonts/ComingSoon-Regular.ttf"),
    file("assets/fonts/JustMeAgainDownHere.ttf"),
    dataUri("public/assets/logo-sm.png", "image/png"),
    dataUri("public/assets/gift-card-table.jpg", "image/jpeg"),
  ]);

  const image = new ImageResponse(
    (
      <div
        style={{
          width: W,
          height: H,
          background: PAPER_2,
          padding: PAD,
          display: "flex",
          gap: PAD,
          fontFamily: "Coming Soon",
          color: INK,
        }}
      >
        <Front g={g} logo={logo} photo={photo} />
        <Back g={g} />
      </div>
    ),
    {
      width: W,
      height: H,
      fonts: [
        { name: "Coming Soon", data: serif, weight: 400, style: "normal" },
        { name: "Hand", data: hand, weight: 400, style: "normal" },
      ],
    },
  );

  const name = `gift-card-for-${g.to.toLowerCase().replace(/[^a-z0-9]+/g, "-")}.png`;
  image.headers.set(
    "Content-Disposition",
    `${url.searchParams.has("download") ? "attachment" : "inline"}; filename="${name}"`,
  );
  // the picture shows a gift code: never cache it anywhere shared
  image.headers.set("Cache-Control", "private, no-store");
  image.headers.set("X-Robots-Tag", "noindex");
  return image;
}
