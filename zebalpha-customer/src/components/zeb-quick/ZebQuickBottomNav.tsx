"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutGrid, ShoppingCart, Package } from "lucide-react";
import { useZebQuick } from "@/context/ZebQuickContext";
import {
  ZEBALPHA_EXPLICIT_STORE_KEY,
  ZEBQUICK_COLD_BOOT_ROUTED_KEY,
} from "@/components/AndroidZebQuickDefaultRouter";

function FloatingHomeIcon({
  filled = false,
  className = "",
}: {
  filled?: boolean;
  className?: string;
}) {
  if (filled) {
    return (
      <svg
        viewBox="0 0 24 24"
        fill="currentColor"
        className={className}
        aria-hidden="true"
      >
        <path d="M11.3 2.55a1.1 1.1 0 0 1 1.4 0l8.1 6.75a1.2 1.2 0 0 1 .43.92V19.6A1.9 1.9 0 0 1 19.33 21.5h-4.18a1.15 1.15 0 0 1-1.15-1.15v-4.6a1.5 1.5 0 0 0-1.5-1.5h-1a1.5 1.5 0 0 0-1.5 1.5v4.6a1.15 1.15 0 0 1-1.15 1.15H4.67A1.9 1.9 0 0 1 2.77 19.6v-9.38c0-.35.16-.69.43-.92l8.1-6.75Z" />
      </svg>
    );
  }

  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.9}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      <path d="M3 10.5 12 3.2l9 7.3" />
      <path d="M5 9.5V19a1.5 1.5 0 0 0 1.5 1.5H10v-5a1.5 1.5 0 0 1 1.5-1.5h1A1.5 1.5 0 0 1 14 15.5v5h3.5A1.5 1.5 0 0 0 19 19V9.5" />
    </svg>
  );
}

export function ZebQuickBottomNav() {
  const pathname = usePathname();
  const router = useRouter();
  const { cartCount } = useZebQuick();

  useEffect(() => {
    const timer = window.setTimeout(() => {
      [
        "/",
        "/zeb-quick",
        "/zeb-quick/categories",
        "/zeb-quick/cart",
        "/zeb-quick/orders",
      ].forEach((route) => {
        try {
          router.prefetch(route);
        } catch {}
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [router]);

  const tabs: Array<{
    id: "home" | "categories" | "cart" | "orders";
    label: string;
    href: string;
    active: boolean;
    badge?: number;
  }> = [
    {
      id: "home",
      label: "Home",
      href: "/zeb-quick",
      active: pathname === "/zeb-quick",
    },
    {
      id: "categories",
      label: "Categories",
      href: "/zeb-quick/categories",
      active: pathname.startsWith("/zeb-quick/categories"),
    },
    {
      id: "cart",
      label: "Cart",
      href: "/zeb-quick/cart",
      active: pathname.startsWith("/zeb-quick/cart"),
      badge: cartCount,
    },
    {
      id: "orders",
      label: "Orders",
      href: "/zeb-quick/orders",
      active: pathname.startsWith("/zeb-quick/orders"),
    },
  ];

  return (
    <nav
      aria-label="Zebquick Bottom Navigation"
      className="fixed bottom-0 left-0 right-0 z-50 pointer-events-none select-none px-3 pb-[max(env(safe-area-inset-bottom),10px)] pt-1"
    >
      <div className="pointer-events-auto mx-auto flex max-w-[440px] items-center justify-between gap-2.5">
        {/* LEFT: Separate Detached Floating Frosted-White Capsule (Home · Categories · Cart · Orders) */}
        <div
          data-keep-dark="false"
          className="grid h-[64px] flex-1 grid-cols-4 items-center rounded-full bg-white/[0.97] backdrop-blur-2xl border border-[#FFE0C7] px-1.5 shadow-[0_8px_28px_rgba(252,92,42,0.12),0_2px_6px_rgba(35,24,20,0.06)]"
        >
          {tabs.map((tab) => {
            const active = tab.active;
            return (
              <Link
                key={tab.id}
                href={tab.href}
                aria-current={active ? "page" : undefined}
                className="group relative flex h-[54px] flex-col items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
              >
                {/* Active Zebquick Warm Yellow + Light Orange Pill Highlight */}
                {active && (
                  <span
                    aria-hidden="true"
                    style={{
                      background: "linear-gradient(135deg, #FFF3C4 0%, #FFE4CC 100%)",
                    }}
                    className="pointer-events-none absolute inset-0 rounded-full border border-[#FDBA8C]/60"
                  />
                )}

                <div className="relative z-10 flex items-center justify-center">
                  {tab.id === "home" ? (
                    <FloatingHomeIcon
                      filled={active}
                      className={`h-[22px] w-[22px] transition-colors ${
                        active ? "text-[#FC5C2A]" : "text-[#3B2E28]"
                      }`}
                    />
                  ) : tab.id === "categories" ? (
                    <LayoutGrid
                      strokeWidth={active ? 2.2 : 1.85}
                      className={`h-[21px] w-[21px] transition-colors ${
                        active ? "text-[#FC5C2A]" : "text-[#3B2E28]"
                      }`}
                    />
                  ) : tab.id === "cart" ? (
                    <ShoppingCart
                      strokeWidth={active ? 2.2 : 1.85}
                      className={`h-[21px] w-[21px] transition-colors ${
                        active ? "text-[#FC5C2A]" : "text-[#3B2E28]"
                      }`}
                    />
                  ) : (
                    <Package
                      strokeWidth={active ? 2.2 : 1.85}
                      className={`h-[21px] w-[21px] transition-colors ${
                        active ? "text-[#FC5C2A]" : "text-[#3B2E28]"
                      }`}
                    />
                  )}

                  {tab.badge !== undefined && tab.badge > 0 && (
                    <span
                      data-photo-overlay="true"
                      style={{ backgroundColor: "#FC5C2A", color: "#FFFFFF" }}
                      className="absolute -top-1.5 -right-2.5 flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 text-[9px] font-black text-white ring-2 ring-white shadow-xs"
                    >
                      {tab.badge > 99 ? "99+" : tab.badge}
                    </span>
                  )}
                </div>

                <span
                  className={`relative z-10 mt-1 text-[10.5px] leading-none tracking-tight transition-colors ${
                    active ? "font-extrabold text-[#E54816]" : "font-medium text-[#3B2E28]"
                  }`}
                >
                  {tab.label}
                </span>
              </Link>
            );
          })}
        </div>

        {/* RIGHT: Separate Detached Floating Circular ZebAlpha Official Logo Orb */}
        <Link
          href="/?store=zebalpha"
          onClick={() => {
            try {
              sessionStorage.setItem(ZEBALPHA_EXPLICIT_STORE_KEY, "1");
              sessionStorage.setItem(ZEBQUICK_COLD_BOOT_ROUTED_KEY, "1");
            } catch {}
          }}
          aria-label="Switch to ZebAlpha"
          data-photo-overlay="true"
          style={{
            backgroundColor: "#38DEEC",
            boxShadow:
              "0 8px 22px rgba(56, 222, 236, 0.38), 0 2px 6px rgba(35, 24, 20, 0.12)",
          }}
          className="relative flex h-[64px] w-[64px] shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white transition-transform duration-150 active:scale-90 hover:scale-105"
        >
          <img
            src="/zebalpha-orb-logo.png"
            alt="ZebAlpha"
            width={64}
            height={64}
            className="h-full w-full object-cover select-none pointer-events-none"
            draggable={false}
          />
        </Link>
      </div>
    </nav>
  );
}
