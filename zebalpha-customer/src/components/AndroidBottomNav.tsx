"use client";

import { useEffect } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { LayoutGrid, User } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useIsNativeApp } from "@/lib/platform";
import { useLanguage } from "@/context/LanguageContext";
import { useExperienceTheme } from "@/context/ExperienceThemeContext";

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

export function AndroidBottomNav() {
  const isNativeApp = useIsNativeApp();
  const pathname = usePathname();
  const router = useRouter();
  const { user } = useAuth();
  const { t } = useLanguage();
  const { experience } = useExperienceTheme();

  // Background-prefetch core bottom nav routes so tab switching is instant
  useEffect(() => {
    if (!isNativeApp) return;
    const timer = window.setTimeout(() => {
      ["/", "/categories", "/assistant", "/zeb-quick", "/profile"].forEach((route) => {
        try {
          router.prefetch(route);
        } catch {}
      });
    }, 800);
    return () => window.clearTimeout(timer);
  }, [isNativeApp, router]);

  // Only render on native Capacitor Android app shell or preview mode
  if (!isNativeApp) return null;

  // Isolate ZebQuick Quick Commerce sub-app from ZebAlpha's bottom nav
  if (pathname?.startsWith("/zeb-quick")) return null;

  // Hide global bottom bar on product detail routes where sticky Cart / Buy Now owns the dock
  if (pathname && /^\/products\/[^/]+/.test(pathname)) return null;

  const isHomeActive = pathname === "/";
  const isCategoriesActive =
    pathname.startsWith("/categories") || pathname.startsWith("/category");
  const isAlphaAiActive = pathname.startsWith("/assistant");
  const isAccountActive =
    pathname.startsWith("/profile") ||
    pathname === "/login" ||
    pathname === "/signup" ||
    pathname.startsWith("/orders");

  const navItems: Array<{
    id: string;
    label: string;
    href: string;
    isActive: boolean;
    isCenterAi?: boolean;
  }> = [
    {
      id: "home",
      label: t("nav_home") || "Home",
      href: "/",
      isActive: isHomeActive,
    },
    {
      id: "categories",
      label: t("nav_categories") || "Categories",
      href: "/categories",
      isActive: isCategoriesActive,
    },
    {
      id: "alpha_ai",
      label: t("nav_alpha_ai") || "Alpha AI",
      href: "/assistant",
      isActive: isAlphaAiActive,
      isCenterAi: true,
    },
    {
      id: "account",
      label: t("nav_account") || "Account",
      href: user ? "/profile" : "/profile",
      isActive: isAccountActive,
    },
  ];

  return (
    <>
      {/* Safe bottom spacer so page content is never hidden behind floating pill navigation */}
      <div className="h-[88px] w-full shrink-0 pointer-events-none" aria-hidden="true" />

      <nav
        aria-label="Android Bottom Navigation"
        className="fixed bottom-0 left-0 right-0 z-50 pointer-events-none select-none px-3 pb-[max(env(safe-area-inset-bottom),10px)] pt-1"
      >
        <div className="pointer-events-auto mx-auto flex max-w-[440px] items-center justify-between gap-2.5">
          {/* LEFT: Floating Frosted-White Capsule (Home · Categories · Alpha AI · Account) */}
          <div
            data-keep-dark="false"
            className="grid h-[64px] flex-1 grid-cols-4 items-center rounded-full bg-white/[0.96] backdrop-blur-2xl border border-[#DCE3EE] px-1.5 shadow-[0_8px_28px_rgba(15,23,42,0.12),0_2px_6px_rgba(15,23,42,0.06)]"
          >
            {navItems.map((item) => {
              const active = item.isActive;

              if (item.isCenterAi) {
                return (
                  <Link
                    key={item.id}
                    href={item.href}
                    aria-current={active ? "page" : undefined}
                    aria-label="Open Alpha AI Shopping Assistant"
                    className="group relative flex h-[54px] flex-col items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
                  >
                    {active && (
                      <span
                        aria-hidden="true"
                        className="pointer-events-none absolute inset-0 rounded-full bg-[#E5EBF5]"
                      />
                    )}
                    <span
                      data-photo-overlay="true"
                      className="relative z-10 flex h-[31px] w-[31px] items-center justify-center rounded-full bg-[#0C1D3A] p-[1.5px] ring-1 ring-slate-200/90 shadow-sm transition-transform duration-200 group-hover:scale-105"
                    >
                      <img
                        src={experience.assets?.festivalLogoUrl || "/official-logo-sm.png"}
                        alt="Alpha AI"
                        className="h-full w-full rounded-full object-cover"
                      />
                      {/* Bright Green Live Status Dot */}
                      <span
                        aria-hidden="true"
                        className="absolute -top-0.5 -right-0.5 h-2.5 w-2.5 rounded-full bg-[#22C55E] ring-[2px] ring-white shadow-sm"
                      />
                    </span>
                    <span
                      className={`relative z-10 mt-1 text-[10.5px] leading-none tracking-tight ${
                        active ? "font-extrabold text-[#1A63F5]" : "font-bold text-[#0F172A]"
                      }`}
                    >
                      {item.label}
                    </span>
                  </Link>
                );
              }

              return (
                <Link
                  key={item.id}
                  href={item.href}
                  aria-current={active ? "page" : undefined}
                  className="group relative flex h-[54px] flex-col items-center justify-center rounded-full transition-transform duration-150 active:scale-95"
                >
                  {/* Active Cool-Slate Rounded Capsule Highlight (Exact Mockup Style) */}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute inset-0 rounded-full bg-[#E5EBF5]"
                    />
                  )}

                  <div className="relative z-10 flex items-center justify-center">
                    {item.id === "home" ? (
                      <FloatingHomeIcon
                        filled={active}
                        className={`h-[22px] w-[22px] transition-colors ${
                          active ? "text-[#1A63F5]" : "text-[#1E293B]"
                        }`}
                      />
                    ) : item.id === "categories" ? (
                      <LayoutGrid
                        strokeWidth={active ? 2.2 : 1.85}
                        className={`h-[21px] w-[21px] transition-colors ${
                          active ? "text-[#1A63F5]" : "text-[#1E293B]"
                        }`}
                      />
                    ) : (
                      <User
                        strokeWidth={active ? 2.2 : 1.85}
                        className={`h-[21px] w-[21px] transition-colors ${
                          active ? "text-[#1A63F5]" : "text-[#1E293B]"
                        }`}
                      />
                    )}
                  </div>

                  <span
                    className={`relative z-10 mt-1 text-[10.5px] leading-none tracking-tight transition-colors ${
                      active ? "font-extrabold text-[#1A63F5]" : "font-medium text-[#1E293B]"
                    }`}
                  >
                    {item.label}
                  </span>
                </Link>
              );
            })}
          </div>

          {/* RIGHT: Separate Detached Floating Circular Official ZebQuick Logo Orb */}
          <Link
            href="/zeb-quick"
            onClick={() => {
              try {
                sessionStorage.setItem("zebquick_manual_switch_v1", "1");
                sessionStorage.removeItem("zebalpha_explicit_main_store_v1");
              } catch {}
            }}
            aria-label="Open ZebQuick Express Delivery"
            data-photo-overlay="true"
            style={{
              backgroundColor: "#FC5C2A",
              boxShadow:
                "0 8px 22px rgba(252, 92, 42, 0.45), 0 2px 6px rgba(15, 23, 42, 0.14)",
            }}
            className="relative flex h-[64px] w-[64px] shrink-0 items-center justify-center overflow-hidden rounded-full border-2 border-white transition-transform duration-150 active:scale-90 hover:scale-105"
          >
            <img
              src="/zebquick-logo-mark.png"
              alt="ZebQuick"
              width={64}
              height={64}
              className="h-full w-full object-cover select-none pointer-events-none"
              draggable={false}
            />
          </Link>
        </div>
      </nav>
    </>
  );
}
