"use client";

import { useEffect, useMemo, useState } from "react";
import { useZebQuick } from "@/context/ZebQuickContext";

const FALLBACK_TILES = [
  "/official-logo-sm.png",
];

function ZebQuickSplashBadgeIcon() {
  return (
    <div
      data-photo-overlay="true"
      style={{
        background:
          "linear-gradient(145deg, #FF6B0A 0%, #FF5200 54%, #EA3800 100%)",
        boxShadow:
          "0 12px 28px rgba(255, 82, 0, 0.30), 0 3px 8px rgba(234, 56, 0, 0.18), inset 0 1px 1px rgba(255, 255, 255, 0.34)",
      }}
      className="relative flex h-[70px] w-[70px] items-center justify-center rounded-[20px] select-none overflow-hidden"
    >
      <svg
        viewBox="0 0 100 100"
        className="h-full w-full"
        fill="none"
        aria-hidden="true"
      >
        {/* Dynamic forward speed-arrow swoosh above 'ick' */}
        <path
          d="M52 38 L78 33 L70 43 L83 36 L65 48 L69 40 L48 41 Z"
          fill="#FFFFFF"
          opacity="0.96"
        />
        <path
          d="M44 36.5 H64"
          stroke="#FFFFFF"
          strokeWidth="2.1"
          strokeLinecap="round"
          opacity="0.88"
        />
        <path
          d="M49 32.5 H68"
          stroke="#FFFFFF"
          strokeWidth="1.6"
          strokeLinecap="round"
          opacity="0.72"
        />
        {/* Crisp italic white Zebquick wordmark inside app badge */}
        <text
          x="50"
          y="61"
          textAnchor="middle"
          fill="#FFFFFF"
          fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
          fontSize="18.5"
          fontWeight="900"
          fontStyle="italic"
          letterSpacing="-0.6"
        >
          Zebquick
        </text>
      </svg>
    </div>
  );
}

function ZebQuickHeroWordmark() {
  return (
    <div className="mt-3.5 flex items-center justify-center select-none">
      <svg
        viewBox="0 0 320 76"
        className="h-[54px] w-auto max-w-[268px] overflow-visible"
        fill="none"
        role="img"
        aria-label="ZebQuick"
      >
        <defs>
          <linearGradient id="zqWordOrange" x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor="#FF7A1A" />
            <stop offset="55%" stopColor="#FF5200" />
            <stop offset="100%" stopColor="#E63900" />
          </linearGradient>
          <linearGradient id="zqSweepGlow" x1="0%" y1="0%" x2="100%" y2="0%">
            <stop offset="0%" stopColor="#FF8C38" stopOpacity="0.18" />
            <stop offset="60%" stopColor="#FF5500" stopOpacity="0.95" />
            <stop offset="100%" stopColor="#E63900" stopOpacity="1" />
          </linearGradient>
        </defs>

        {/* Speed lines + soaring forward arrow swoosh above 'quick' */}
        <path
          d="M174 16 L248 6 L224 27 L256 14 L212 37 L223 22 L166 23 Z"
          fill="url(#zqWordOrange)"
          stroke="#FFFFFF"
          strokeWidth="1.4"
          strokeLinejoin="round"
        />
        <path
          d="M158 14.5 H205"
          stroke="url(#zqSweepGlow)"
          strokeWidth="2.6"
          strokeLinecap="round"
        />
        <path
          d="M167 9.5 H220"
          stroke="url(#zqSweepGlow)"
          strokeWidth="2"
          strokeLinecap="round"
        />

        {/* Lower dynamic ribbon tail sweeping beneath 'quick' */}
        <path
          d="M138 64 C174 68 232 63 292 52 C245 58 188 60 144 58 Z"
          fill="url(#zqWordOrange)"
          opacity="0.9"
        />

        {/* Bold italic 'Zeb' in deep crisp charcoal-navy */}
        <text
          x="18"
          y="58"
          fill="#111827"
          fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
          fontSize="47"
          fontWeight="900"
          fontStyle="italic"
          letterSpacing="-1.6"
        >
          Zeb
        </text>

        {/* Stylized outlined+filled italic 'quick' matching mockup */}
        <text
          x="128"
          y="58"
          fill="#FFFFFF"
          stroke="url(#zqWordOrange)"
          strokeWidth="6.5"
          strokeLinejoin="round"
          paintOrder="stroke fill"
          fontFamily="system-ui, -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif"
          fontSize="47"
          fontWeight="900"
          fontStyle="italic"
          letterSpacing="-1.6"
        >
          quick
        </text>
      </svg>
    </div>
  );
}

export function ZebQuickEntrySplash() {
  const { pincode, subcategories } = useZebQuick();
  const [visible, setVisible] = useState(true);
  const [fading, setFading] = useState(false);
  const [productImages, setProductImages] = useState<string[]>([]);

  useEffect(() => {
    let active = true;
    fetch(`/api/zeb-quick/products?pincode=${encodeURIComponent(pincode)}`)
      .then((r) => r.json())
      .then((data) => {
        if (!active) return;
        const list = Array.isArray(data.products) ? data.products : [];
        const imgs = list
          .map((p: any) => p.image_url || (Array.isArray(p.images) ? p.images[0] : ""))
          .filter((u: any): u is string => typeof u === "string" && u.trim().length > 0);
        if (imgs.length > 0) setProductImages(imgs);
      })
      .catch(() => {});

    const fadeTimer = window.setTimeout(() => setFading(true), 1500);
    const hideTimer = window.setTimeout(() => setVisible(false), 1850);
    return () => {
      active = false;
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, [pincode]);

  const tilePool = useMemo(() => {
    const subImgs = subcategories
      .map((s) => s.image_url)
      .filter((u): u is string => typeof u === "string" && u.trim().length > 0);
    const merged = Array.from(new Set([...productImages, ...subImgs]));
    const base = merged.length > 0 ? merged : FALLBACK_TILES;
    const repeated: string[] = [];
    while (repeated.length < 18) {
      repeated.push(...base);
    }
    return repeated.slice(0, 18);
  }, [productImages, subcategories]);

  if (!visible) return null;

  const row1 = [...tilePool.slice(0, 6), ...tilePool.slice(0, 6)];
  const row2 = [...tilePool.slice(6, 12), ...tilePool.slice(6, 12)];
  const row3 = [...tilePool.slice(12, 18), ...tilePool.slice(12, 18)];

  return (
    <div
      className={`fixed inset-0 z-[100] flex flex-col justify-between overflow-hidden bg-white transition-opacity duration-350 ${
        fading ? "opacity-0 pointer-events-none" : "opacity-100"
      }`}
    >
      <style>{`
        @keyframes zebquickMarquee {
          0% { transform: translateX(0); }
          100% { transform: translateX(-50%); }
        }
        @keyframes zebquickSplashProgress {
          0% { width: 10%; }
          70% { width: 82%; }
          100% { width: 100%; }
        }
        .zebquick-row-1 { animation: zebquickMarquee 16s linear infinite; }
        .zebquick-row-2 { animation: zebquickMarquee 20s linear infinite; }
        .zebquick-row-3 { animation: zebquickMarquee 14s linear infinite; }
        .zebquick-splash-progress { animation: zebquickSplashProgress 1.48s cubic-bezier(0.22, 1, 0.36, 1) forwards; }
      `}</style>

      {/* Top 3-Row Staggered Product Marquee */}
      <div className="relative pt-[max(env(safe-area-inset-top),2.25rem)] space-y-3 select-none">
        {[
          { items: row1, cls: "zebquick-row-1" },
          { items: row2, cls: "zebquick-row-2 -ml-10" },
          { items: row3, cls: "zebquick-row-3 -ml-4" },
        ].map((row, rIdx) => (
          <div key={rIdx} className="overflow-hidden">
            <div className={`flex w-max gap-3 ${row.cls}`}>
              {row.items.map((src, idx) => (
                <div
                  key={`${rIdx}-${idx}`}
                  className="h-24 w-24 shrink-0 overflow-hidden rounded-2xl border border-[#E6F2FE] bg-[#F4F9FE] p-2 shadow-[0_2px_10px_rgba(14,165,233,0.05)] flex items-center justify-center"
                >
                  <img
                    src={src}
                    alt="ZebQuick product"
                    className="h-full w-full object-contain rounded-xl"
                  />
                </div>
              ))}
            </div>
          </div>
        ))}

        {/* Soft White Bottom Fade */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 h-24 bg-gradient-to-b from-transparent via-white/85 to-white" />
      </div>

      {/* Soft Curved Bottom Corner Waves (Exact Splash Framing) */}
      <svg
        viewBox="0 0 390 120"
        preserveAspectRatio="none"
        className="pointer-events-none absolute inset-x-0 bottom-0 h-28 w-full"
        aria-hidden="true"
      >
        <path
          d="M0 24 C45 55 82 94 128 120 L0 120 Z"
          fill="#FFF1E6"
        />
        <path
          d="M0 54 C36 80 68 104 102 120 L0 120 Z"
          fill="#FFE0C7"
          opacity="0.72"
        />
        <path
          d="M390 24 C345 55 308 94 262 120 L390 120 Z"
          fill="#FFF1E6"
        />
        <path
          d="M390 54 C354 80 322 104 288 120 L390 120 Z"
          fill="#FFE0C7"
          opacity="0.72"
        />
      </svg>

      {/* Bottom ZebQuick Brand Splash */}
      <div className="relative z-10 flex flex-col items-center px-6 pb-[max(env(safe-area-inset-bottom),3rem)] pt-4 text-center">
        <ZebQuickSplashBadgeIcon />

        <ZebQuickHeroWordmark />

        <p className="mt-1.5 text-[14px] font-bold tracking-tight text-[#1E293B]">
          5–6 Hour Express Essentials
        </p>

        {/* Smooth 1.5s Animated Loading Bar */}
        <div className="mt-5 h-[6px] w-[196px] overflow-hidden rounded-full bg-slate-200/90">
          <div
            data-photo-overlay="true"
            style={{
              background:
                "linear-gradient(90deg, #E63900 0%, #FF5500 58%, #FF9045 100%)",
            }}
            className="zebquick-splash-progress h-full rounded-full"
          />
        </div>
      </div>
    </div>
  );
}
