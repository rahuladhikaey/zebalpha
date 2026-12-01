"use client";

import React from "react";
import Link from "next/link";
import { Gift, ArrowRight, CheckCircle2 } from "lucide-react";
import { useFirstOrderOffer } from "@/hooks/useFirstOrderOffer";
import { useCart } from "@/context/CartContext";
import { useOfficialTheme } from "@/lib/platform";

export function FirstOrderOfferBanner() {
  const { config, eligible, loading } = useFirstOrderOffer();
  const { cart } = useCart();
  const isNativeApp = useOfficialTheme();

  if (loading || !config.isActive || !eligible || config.discountAmount <= 0) {
    return null;
  }

  const hasCartItems = cart.length > 0;
  const targetHref = hasCartItems ? "/cart" : "/products";
  const ctaLabel = hasCartItems ? "Claim in Cart" : "Shop Now";

  return (
    <section
      aria-label="First Order Welcome Offer"
      className="mx-auto w-full max-w-[1400px] px-4 md:px-8 mt-4 mb-2"
    >
      <Link
        href={targetHref}
        className={`group relative flex flex-col sm:flex-row sm:items-center justify-between gap-3 overflow-hidden rounded-2xl border px-4 py-3.5 sm:px-6 sm:py-4 transition-all active:scale-[0.99] ${
          isNativeApp
            ? "border-[#93C5FD] bg-gradient-to-r from-[#EFF8FF] via-white to-[#DBEAFE]/80 shadow-[0_8px_24px_rgba(26,99,245,0.10)]"
            : "border-sky-400/35 bg-gradient-to-r from-[#0B172A] via-[#0F172A] to-[#0E1E38] shadow-[0_10px_30px_rgba(26,99,245,0.14)] hover:border-sky-400/60"
        }`}
      >
        {/* Left: Emblem + Headline */}
        <div className="flex items-center gap-3.5 min-w-0">
          <div
            data-photo-overlay="true"
            className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#2563EB] via-[#1A63F5] to-[#0EA5E9] text-white shadow-md"
          >
            <Gift size={20} strokeWidth={2.4} />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span
                data-photo-overlay={isNativeApp ? "true" : undefined}
                style={isNativeApp ? { color: "#FFFFFF" } : undefined}
                className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-black uppercase tracking-wider border ${
                  isNativeApp
                    ? "bg-[#1A63F5] text-white border-[#1D4ED8]"
                    : "bg-sky-400/15 text-sky-300 border-sky-400/35"
                }`}
              >
                {config.badgeText}
              </span>
              <span
                className={`inline-flex items-center gap-1 text-[10px] font-bold ${
                  isNativeApp ? "text-[#15803D]" : "text-emerald-400"
                }`}
              >
                <CheckCircle2 size={11} />
                Auto-Applied
              </span>
            </div>

            <h2
              className={`mt-1 text-sm sm:text-base font-black tracking-tight truncate ${
                isNativeApp ? "text-[#0B1F3A]" : "text-white"
              }`}
            >
              {config.bannerTitle}
            </h2>

            <p
              className={`text-[11px] sm:text-xs font-semibold ${
                isNativeApp ? "text-slate-600" : "text-zinc-400"
              }`}
            >
              {config.minOrderAmount > 0
                ? `Valid on orders ₹${config.minOrderAmount}+`
                : "Valid on all orders"}{" "}
              •{" "}
              {config.allowCod && config.allowOnline
                ? "COD & Online UPI/Card"
                : config.allowOnline
                ? "Online Payments"
                : "Cash on Delivery"}{" "}
              • Code{" "}
              <span
                className={`font-mono font-black ${
                  isNativeApp ? "text-[#1A63F5]" : "text-sky-300"
                }`}
              >
                {config.code}
              </span>
            </p>
          </div>
        </div>

        {/* Right: CTA Pill */}
        <div className="flex items-center justify-end shrink-0">
          <span
            data-photo-overlay={isNativeApp ? "true" : undefined}
            style={isNativeApp ? { color: "#FFFFFF" } : undefined}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-[11px] font-black uppercase tracking-wider transition-all ${
              isNativeApp
                ? "bg-[#1A63F5] text-white shadow-sm"
                : "bg-gradient-to-r from-[#2563EB] to-[#0EA5E9] text-white group-hover:brightness-105"
            }`}
          >
            <span>{ctaLabel}</span>
            <ArrowRight size={13} className="transition-transform group-hover:translate-x-0.5" />
          </span>
        </div>
      </Link>
    </section>
  );
}
