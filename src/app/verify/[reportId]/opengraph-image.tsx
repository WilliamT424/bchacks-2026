// The preview card chat apps show for a verify link (issue #114). Next adds it to og:image and twitter:image.
import { ImageResponse } from "next/og";
import { APP_NAME } from "@/lib/brand";
import { loadLinkCard } from "@/lib/report/loadCard";

export const dynamic = "force-dynamic";
export const alt = `${APP_NAME} vehicle scan report`;
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

// The image renderer can't read CSS variables: these are the dark values from src/styles/tokens.css.
const color = { bg: "#000000", surface: "#1C1C1E", text: "#FFFFFF", muted: "#98989F", ok: "#30D158", warn: "#FFB340" };

export default async function Image({ params }: { params: Promise<{ reportId: string }> }) {
  const card = loadLinkCard((await params).reportId);
  const pill = (text: string, ink: string) => (
    <div style={{ display: "flex", padding: "12px 28px", borderRadius: 999, border: `3px solid ${ink}`, color: ink, fontSize: 30 }}>{text}</div>
  );

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", padding: 48, background: color.bg, color: color.text }}>
        <div style={{ display: "flex", flexDirection: "column", justifyContent: "space-between", width: "100%", padding: 56, borderRadius: 40, background: color.surface }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <div style={{ display: "flex", fontSize: 38 }}>{APP_NAME}</div>
            <div style={{ display: "flex", gap: 16 }}>
              {card.demo && pill("Demo data", color.warn)}
              {card.badge && pill(card.badge, color.ok)}
            </div>
          </div>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 68, lineHeight: 1.15 }}>{card.title}</div>
            <div style={{ display: "flex", flexDirection: "column", marginTop: 20, fontSize: 36, color: color.muted }}>
              {card.facts.map((fact) => (
                <div key={fact} style={{ display: "flex", marginTop: 6 }}>
                  {fact}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    ),
    // A short cache: the answer comes from the stored report, which can be checked again at any time.
    { ...size, headers: { "cache-control": "public, max-age=300" } },
  );
}
