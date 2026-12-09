import { ImageResponse } from "next/og";
import { NextRequest } from "next/server";
import { resolveOgContent } from "@/lib/shareContent";
import { getSiteUrl } from "@/lib/share";

/**
 * シェア用 OGP 画像（1200×630）。
 * 表示文言はクエリの type / id からサーバー側データを引いて決める（任意文言は受け付けない）。
 *   /api/og?type=stage&id=2-1
 *   /api/og?type=audit&id=041
 *   /api/og?type=incident
 *   /api/og?type=home
 */
export async function GET(req: NextRequest) {
  const content = resolveOgContent(req.nextUrl.searchParams);
  const siteHost = new URL(getSiteUrl()).host;

  return new ImageResponse(
    (
      <div
        style={{
          width: "1200px",
          height: "630px",
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          backgroundColor: "#FFFFFF",
          padding: "56px 64px",
          borderTop: "8px solid #2563EB",
          color: "#0F172A",
        }}
      >
        {/* Header */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderBottom: "2px solid #E2E8F0",
            paddingBottom: "24px",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "14px" }}>
            <div
              style={{
                width: "36px",
                height: "36px",
                borderRadius: "6px",
                backgroundColor: "#2563EB",
                color: "#FFFFFF",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                fontSize: "20px",
              }}
            >
              S
            </div>
            <span style={{ fontSize: "26px", color: "#0F172A" }}>SecVerify</span>
          </div>
          <span style={{ fontSize: "18px", color: "#2563EB", letterSpacing: "0.04em" }}>
            {content.badge}
          </span>
        </div>

        {/* Main */}
        <div style={{ display: "flex", flexDirection: "column", gap: "22px" }}>
          <div style={{ display: "flex" }}>
            <span
              style={{
                fontSize: "26px",
                color: "#2563EB",
                backgroundColor: "#EFF6FF",
                padding: "6px 16px",
                borderRadius: "6px",
              }}
            >
              {content.code}
            </span>
          </div>
          <div style={{ fontSize: "64px", color: "#0F172A", lineHeight: 1.15 }}>
            {content.headline}
          </div>
          <div style={{ fontSize: "24px", color: "#475569", lineHeight: 1.4 }}>
            {content.subline}
          </div>
        </div>

        {/* Footer */}
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            borderTop: "2px solid #E2E8F0",
            paddingTop: "20px",
            fontSize: "18px",
            color: "#64748B",
          }}
        >
          <span>Hands-on web security · No login required</span>
          <span style={{ color: "#0F172A" }}>{siteHost}</span>
        </div>
      </div>
    ),
    {
      width: 1200,
      height: 630,
      headers: {
        "Cache-Control": "public, max-age=3600, s-maxage=86400",
      },
    }
  );
}
