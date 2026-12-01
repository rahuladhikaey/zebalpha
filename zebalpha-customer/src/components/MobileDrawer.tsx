"use client";

import Link from "next/link";
import { useEffect } from "react";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { Store, ArrowUpRight, Globe } from "lucide-react";
import { useLanguage } from "@/context/LanguageContext";
import { useIsNativeApp, useOfficialTheme } from "@/lib/platform";
import { useExperienceTheme } from "@/context/ExperienceThemeContext";
import NotificationBell from "./NotificationBell";

type MobileDrawerProps = {
  isOpen: boolean;
  onClose: () => void;
};

export function MobileDrawer({ isOpen, onClose }: MobileDrawerProps) {
  const { user, signOut } = useAuth();
  const router = useRouter();
  const { language, openLanguageModal, t } = useLanguage();
  const isNativeApp = useIsNativeApp();
  const isOfficialTheme = useOfficialTheme();
  const { experience, isFestivalOverride } = useExperienceTheme();
  const theme = experience.themeTokens;

  // Prevent scrolling when drawer is open
  useEffect(() => {
    if (isOpen) {
      document.body.style.overflow = "hidden";
    } else {
      document.body.style.overflow = "unset";
    }
    return () => {
      document.body.style.overflow = "unset";
    };
  }, [isOpen]);

  const handleLogout = async () => {
    onClose();
    await signOut();
    router.refresh();
  };

  return (
    <>
      {/* Backdrop */}
      {isOpen && (
        <div
          className={`fixed inset-0 z-[60] transition-opacity duration-300 opacity-100 ${
            isOfficialTheme ? "bg-black/45 backdrop-blur-sm" : "bg-black/70 backdrop-blur-md"
          }`}
          onClick={onClose}
        />
      )}

      {/* Drawer Panel (Slides in from Left for native Android pattern) */}
      <div
        style={
          isOfficialTheme && isFestivalOverride
            ? {
                backgroundColor: theme.backgroundColor,
                borderColor: theme.borderColor,
                color: theme.primaryText,
              }
            : undefined
        }
        className={`fixed left-0 top-0 z-[70] h-full w-[85%] max-w-[320px] shadow-2xl transition-transform duration-300 ease-out ${
          isOfficialTheme
            ? "bg-white border-r border-[#BAE6FD] text-[#0B1F3A]"
            : "bg-neutral-950 border-r border-neutral-800 text-white"
        } ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        <div className="flex flex-col h-full">
          {/* Header */}
          <div
            style={
              isOfficialTheme && isFestivalOverride
                ? { backgroundColor: theme.surfaceColor, borderColor: theme.borderColor }
                : undefined
            }
            className={`flex items-center justify-between p-6 border-b ${
              isOfficialTheme ? "border-[#BAE6FD] bg-gradient-to-r from-[#E0F2FE] via-[#EFF8FF] to-white" : "border-neutral-800"
            }`}
          >
            <div className="flex items-center gap-3">
              <div
                className={`h-8 w-8 rounded-full overflow-hidden bg-black flex items-center justify-center p-0.5 ${
                  isOfficialTheme ? "border border-[#1A63F5]" : "border border-zinc-800"
                }`}
              >
                <img
                  src="/official-logo-sm.png"
                  alt="ZebAlpha Logo"
                  className="h-full w-full object-cover rounded-full"
                />
              </div>
              <span className={`text-base font-black tracking-[0.2em] uppercase ${isOfficialTheme ? "text-[#0B1F3A]" : "text-white"}`}>
                ZEBALPHA
              </span>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <div onClick={onClose}>
                <NotificationBell
                  style={
                    isOfficialTheme && isFestivalOverride
                      ? {
                          backgroundColor: theme.cardBackground,
                          borderColor: theme.borderColor,
                          color: theme.primaryText,
                        }
                      : undefined
                  }
                  className={`relative flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                    isOfficialTheme
                      ? "bg-white border-[#BAE6FD] text-[#1D4ED8] hover:bg-[#EFF6FF]"
                      : "bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white"
                  }`}
                  iconClassName="h-4 w-4 stroke-[2.2]"
                />
              </div>
              <button
                onClick={onClose}
                aria-label="Close menu"
                style={
                  isOfficialTheme && isFestivalOverride
                    ? {
                        backgroundColor: theme.cardBackground,
                        borderColor: theme.borderColor,
                        color: theme.primaryText,
                      }
                    : undefined
                }
                className={`flex h-9 w-9 items-center justify-center rounded-xl border transition-colors ${
                  isOfficialTheme
                    ? "bg-white border-[#BAE6FD] text-[#0B1F3A] hover:bg-[#EFF6FF]"
                    : "bg-neutral-900 border-neutral-800 text-neutral-400 hover:text-white"
                }`}
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" aria-hidden="true">
                  <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2.5} d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>
          </div>

          {/* Body */}
          <div className="flex-1 overflow-y-auto p-6 scrollbar-hide space-y-8">
            {/* User Account Section */}
            <div>
              <h3 className={`text-[10px] font-black uppercase tracking-[0.25em] mb-4 ${isOfficialTheme ? "text-[#1D4ED8]" : "text-neutral-400"}`}>Account</h3>
              {user ? (
                <div className="space-y-4">
                  <div
                    className={`flex items-center gap-3 p-3.5 rounded-2xl border ${
                      isOfficialTheme
                        ? "bg-[#F0F9FF] border-[#BAE6FD] shadow-xs"
                        : "bg-neutral-900 border-neutral-800"
                    }`}
                  >
                    <div
                      data-photo-overlay={isOfficialTheme ? "true" : undefined}
                      style={isOfficialTheme ? { color: "#FFFFFF" } : undefined}
                      className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-full font-black text-sm uppercase ${
                        isOfficialTheme
                          ? "bg-gradient-to-br from-[#2563EB] to-[#0EA5E9] text-white"
                          : "bg-white text-black"
                      }`}
                      aria-hidden="true"
                    >
                      {user.email?.[0]}
                    </div>
                    <div className="min-w-0">
                      <p className={`text-sm font-black truncate ${isOfficialTheme ? "text-[#0B1F3A]" : "text-white"}`}>
                        {user.user_metadata?.full_name || user.email?.split("@")[0]}
                      </p>
                      <p className={`text-xs truncate ${isOfficialTheme ? "text-slate-500" : "text-neutral-400"}`}>{user.email}</p>
                    </div>
                  </div>
                  <nav className="space-y-1">
                    <Link href="/profile" onClick={onClose} className={`flex items-center py-2.5 text-sm font-bold border-b ${isOfficialTheme ? "text-[#0F172A] hover:text-[#1A63F5] border-[#E0F2FE]" : "text-neutral-300 hover:text-white border-neutral-900"}`}>
                      View Profile
                    </Link>
                    <Link href="/profile/orders" onClick={onClose} className={`flex items-center py-2.5 text-sm font-bold border-b ${isOfficialTheme ? "text-[#0F172A] hover:text-[#1A63F5] border-[#E0F2FE]" : "text-neutral-300 hover:text-white border-neutral-900"}`}>
                      My Orders
                    </Link>
                    <Link href="/wishlist" onClick={onClose} className={`flex items-center py-2.5 text-sm font-bold border-b ${isOfficialTheme ? "text-[#0F172A] hover:text-[#1A63F5] border-[#E0F2FE]" : "text-neutral-300 hover:text-white border-neutral-900"}`}>
                      My Wishlist
                    </Link>
                    <button onClick={handleLogout} className={`flex w-full items-center py-2.5 text-sm font-bold ${isOfficialTheme ? "text-slate-500 hover:text-[#0B1F3A]" : "text-neutral-400 hover:text-white"}`}>
                      Sign Out
                    </button>
                  </nav>
                </div>
              ) : (
                <div
                  className={`p-5 rounded-2xl border text-center ${
                    isOfficialTheme
                      ? "bg-[#F0F9FF] border-[#BAE6FD] shadow-xs"
                      : "bg-neutral-900 border-neutral-800"
                  }`}
                >
                  <p className={`text-xs font-medium mb-4 ${isOfficialTheme ? "text-slate-600" : "text-neutral-400"}`}>Log in to track orders and save your wishlist.</p>
                  <Link
                    href="/login"
                    onClick={onClose}
                    data-photo-overlay={isOfficialTheme ? "true" : undefined}
                    style={isOfficialTheme ? { color: "#FFFFFF" } : undefined}
                    className={`inline-flex w-full items-center justify-center rounded-xl px-4 py-2.5 text-xs font-black uppercase tracking-wider transition ${
                      isOfficialTheme
                        ? "bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] text-white shadow-sm"
                        : "bg-white text-black hover:bg-neutral-200"
                    }`}
                  >
                    Sign In
                  </Link>
                </div>
              )}
              {isNativeApp && (
                <div className="mt-3">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      openLanguageModal();
                    }}
                    className="w-full flex items-center justify-between p-3 rounded-2xl bg-white border border-[#BAE6FD] text-left hover:border-[#1A63F5] transition-all active:scale-[0.98]"
                  >
                    <div className="flex items-center gap-3">
                      <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#E0F2FE] text-[#1A63F5]">
                        <Globe size={16} />
                      </span>
                      <div>
                        <span className="text-xs font-bold text-[#0B1F3A] block">
                          {t("language_settings")}
                        </span>
                        <span className="text-[10px] text-slate-500 font-medium">
                          {language === "hi" ? "🇮🇳 हिंदी" : language === "bn" ? "🇧🇩 বাংলা" : "🇬🇧 English"}
                        </span>
                      </div>
                    </div>
                    <span className="text-[10px] font-black uppercase tracking-wider text-[#1D4ED8] border border-[#93C5FD] rounded-lg px-2 py-1 bg-[#EFF6FF]">
                      {language === "hi" ? "बदलें" : language === "bn" ? "বদলান" : "Change"}
                    </span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Access Section */}
            <div>
              <h3 className={`text-[10px] font-black uppercase tracking-[0.25em] mb-4 ${isOfficialTheme ? "text-[#1D4ED8]" : "text-neutral-400"}`}>Collections</h3>
              <nav className="space-y-1">
                {[
                  { name: "Store Home", href: "/" },
                  { name: "Browse Categories", href: "/categories" },
                  { name: "All Apparel", href: "/products" },
                  { name: "Track Order", href: "/profile/orders" },
                ].map((item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={onClose}
                    className={`flex items-center py-2.5 text-sm font-bold transition-colors border-b ${
                      isOfficialTheme
                        ? "text-[#0F172A] hover:text-[#1A63F5] border-[#E0F2FE]"
                        : "text-neutral-300 hover:text-white border-neutral-900"
                    }`}
                  >
                    {item.name}
                  </Link>
                ))}

                {/* Sell on ZebAlpha Link */}
                <div className="pt-2">
                  <Link
                    href="/seller"
                    onClick={onClose}
                    className={`flex items-center justify-between p-3 rounded-xl border transition-all shadow-sm group active:scale-95 ${
                      isOfficialTheme
                        ? "bg-gradient-to-r from-[#EFF8FF] via-[#E0F2FE] to-[#DBEAFE]/80 border-[#93C5FD] text-[#0B1F3A]"
                        : "bg-gradient-to-r from-emerald-500/20 via-emerald-500/10 to-transparent border-emerald-500/35 text-white hover:border-emerald-400"
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <span
                        data-photo-overlay={isOfficialTheme ? "true" : undefined}
                        style={isOfficialTheme ? { color: "#FFFFFF" } : undefined}
                        className={`flex h-7 w-7 items-center justify-center rounded-lg ${
                          isOfficialTheme ? "bg-gradient-to-br from-[#2563EB] to-[#0EA5E9] text-white shadow-xs" : "bg-emerald-500 text-white"
                        }`}
                      >
                        <Store className="h-3.5 w-3.5 stroke-[2.5]" />
                      </span>
                      <div>
                        <p
                          className={`text-xs font-black uppercase tracking-wider ${
                            isOfficialTheme ? "text-[#1D4ED8]" : "text-emerald-300 group-hover:text-emerald-200"
                          }`}
                        >
                          Sell on ZebAlpha
                        </p>
                        <p className={`text-[10px] font-medium ${isOfficialTheme ? "text-slate-600" : "text-neutral-400"}`}>Small Business & Seller Hub</p>
                      </div>
                    </div>
                    <ArrowUpRight className={`h-4 w-4 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition-transform ${isOfficialTheme ? "text-[#1A63F5]" : "text-emerald-400"}`} />
                  </Link>
                </div>
              </nav>
            </div>

            {/* Customer Care Section */}
            <div>
              <h3 className={`text-[10px] font-black uppercase tracking-[0.25em] mb-4 ${isOfficialTheme ? "text-[#1D4ED8]" : "text-neutral-400"}`}>Brand & Help</h3>
              <nav className="space-y-1">
                {[
                  { name: "About ZebAlpha", href: "/about" },
                  { name: "Sell on ZebAlpha", href: "/seller" },
                  { name: "Contact & Support", href: "/contact" },
                  { name: "Privacy Policy", href: "/privacy-policy" },
                  { name: "Terms & Conditions", href: "/terms-and-conditions" },
                  { name: "Blogs & Stories", href: "/blogs" },
                ].map((item) => (
                  <Link
                    key={item.name}
                    href={item.href}
                    onClick={onClose}
                    className={`flex items-center py-2.5 text-sm font-bold transition-colors border-b last:border-0 ${
                      isOfficialTheme
                        ? "text-[#0F172A] hover:text-[#1A63F5] border-[#E0F2FE]"
                        : "text-neutral-300 hover:text-white border-neutral-900"
                    }`}
                  >
                    {item.name}
                  </Link>
                ))}
              </nav>
            </div>
          </div>

          {/* Footer inside Drawer */}
          <div className={`border-t p-5 ${isOfficialTheme ? "border-[#BAE6FD] bg-[#EFF8FF]" : "border-neutral-800 bg-black"}`}>
            <p className={`text-[9px] font-black uppercase tracking-[0.25em] text-center ${isOfficialTheme ? "text-[#1E40AF]" : "text-neutral-500"}`}>
              © 2026 ZEBALPHA • APPAREL
            </p>
          </div>
        </div>
      </div>
    </>
  );
}

