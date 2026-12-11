"use client";

import { useEffect, useMemo, useState } from "react";
import { useZebQuick } from "@/context/ZebQuickContext";

const FALLBACK_TILES = [
  "/official-logo-sm.png",
];

export function ZebQuickEntrySplash() {
  const { pincode, subcategories } = useZebQuick();
  const [visible, setVisible] = useState(false);
  const [fading, setFading] = useState(false);
  const [productImages, setProductImages] = useState<string[]>([]);

  useEffect(() => {
    // Only show the marquee transition splash when user manually switches from ZebAlpha -> ZebQuick
    // (Prevents double splash on cold Android App launch where AppLaunchSplashController already plays!)
    let shouldPlay = false;
    try {
      if (sessionStorage.getItem("zebquick_manual_switch_v1") === "1") {
        shouldPlay = true;
        sessionStorage.removeItem("zebquick_manual_switch_v1");
      }
    } catch {}

    if (!shouldPlay) {
      setVisible(false);
      return;
    }

    setVisible(true);
    setFading(false);

    const fadeTimer = window.setTimeout(() => setFading(true), 1250);
    const hideTimer = window.setTimeout(() => setVisible(false), 1600);
    return () => {
      window.clearTimeout(fadeTimer);
      window.clearTimeout(hideTimer);
    };
  }, []);

  useEffect(() => {
    if (!visible) return;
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
    return () => {
      active = false;
    };
  }, [visible, pincode]);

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
        <div
          style={{
            backgroundColor: "#FC5C2A",
            boxShadow: "0 14px 30px rgba(252, 92, 42, 0.30)",
          }}
          className="flex items-center justify-center rounded-2xl px-6 py-3.5"
        >
          <img
            src="/zebquick-wordmark.png"
            alt="ZebQuick"
            width={180}
            height={58}
            className="h-11 w-auto object-contain"
          />
        </div>

        <p className="mt-3 text-[13px] font-extrabold tracking-tight text-[#1E293B]">
          Same-Day &amp; 48-Hr Fashion &amp; Beauty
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
