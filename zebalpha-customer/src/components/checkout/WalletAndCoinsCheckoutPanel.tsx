"use client";

import React from "react";
import Link from "next/link";
import { Wallet, Coins, Gift, Lock, CheckCircle2, Sparkles } from "lucide-react";
import type { WalletCoinRedemptionOutput } from "@/lib/referralWalletTypes";

interface WalletAndCoinsCheckoutPanelProps {
  isLoggedIn: boolean;
  walletCash: number;
  alphaCoins: number;
  coinsPerRupee: number;
  redemption: WalletCoinRedemptionOutput;
  useWalletCash: boolean;
  onToggleWalletCash: (next: boolean) => void;
  useAlphaCoins: boolean;
  onToggleAlphaCoins: (next: boolean) => void;
  showFirstOrderVsFriendSwitch?: boolean;
  firstOrderCode?: string;
  firstOrderAmount?: number;
  friendCouponCode?: string | null;
  friendCouponAmount?: number;
  preferManualCoupon: boolean;
  onSelectOfferMode?: (useFriendCoupon: boolean) => void;
}

export function WalletAndCoinsCheckoutPanel({
  isLoggedIn,
  walletCash,
  alphaCoins,
  coinsPerRupee,
  redemption,
  useWalletCash,
  onToggleWalletCash,
  useAlphaCoins,
  onToggleAlphaCoins,
  showFirstOrderVsFriendSwitch = false,
  firstOrderCode = "FIRST100",
  firstOrderAmount = 100,
  friendCouponCode,
  friendCouponAmount = 50,
  preferManualCoupon,
  onSelectOfferMode,
}: WalletAndCoinsCheckoutPanelProps) {
  const hasAnyBalance = walletCash > 0 || alphaCoins > 0;
  if (!showFirstOrderVsFriendSwitch && (!isLoggedIn || !hasAnyBalance)) {
    return null;
  }

  return (
    <div className="space-y-3 my-4">
      {/* 1. Mutual Exclusivity Offer Selector: FIRST100 (₹100) vs Friend Coupon (₹50) */}
      {showFirstOrderVsFriendSwitch && friendCouponCode && onSelectOfferMode && (
        <div className="rounded-2xl border-2 border-[#93C5FD] bg-[#F0F9FF] p-3.5 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#1D4ED8] flex items-center gap-1.5">
              <Gift className="h-3.5 w-3.5" /> Choose 1 Offer (Cannot Stack)
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => onSelectOfferMode(false)}
              className={`rounded-xl border-2 p-2.5 text-left transition cursor-pointer ${
                !preferManualCoupon
                  ? "border-[#1A63F5] bg-white shadow-sm ring-2 ring-[#BFDBFE]"
                  : "border-[#DCEBFF] bg-white/70 opacity-80 hover:opacity-100"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-black text-[#111827]">1st Order Offer</span>
                <span className="rounded-md bg-[#EFF6FF] px-1.5 py-0.5 text-[10px] font-black text-[#1A63F5]">
                  -₹{firstOrderAmount}
                </span>
              </div>
              <p className="text-[10px] font-semibold text-[#475569] mt-0.5">
                Code {firstOrderCode} (Best saving)
              </p>
            </button>

            <button
              type="button"
              onClick={() => onSelectOfferMode(true)}
              className={`rounded-xl border-2 p-2.5 text-left transition cursor-pointer ${
                preferManualCoupon
                  ? "border-[#1A63F5] bg-white shadow-sm ring-2 ring-[#BFDBFE]"
                  : "border-[#DCEBFF] bg-white/70 opacity-80 hover:opacity-100"
              }`}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-xs font-black text-[#111827]">Friend Coupon</span>
                <span className="rounded-md bg-[#ECFDF5] px-1.5 py-0.5 text-[10px] font-black text-[#15803D]">
                  -₹{friendCouponAmount}
                </span>
              </div>
              <p className="text-[10px] font-semibold text-[#475569] mt-0.5 truncate">
                {friendCouponCode} • Helps your friend earn!
              </p>
            </button>
          </div>
        </div>
      )}

      {/* 2. ZebAlpha Wallet Cash + Alpha Coins Redemption Box */}
      {isLoggedIn && hasAnyBalance && (
        <div className="rounded-2xl border-2 border-[#BFDBFE] bg-white p-3.5 sm:p-4 space-y-3 shadow-sm">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11px] font-black uppercase tracking-wider text-[#111827] flex items-center gap-1.5">
              <Sparkles className="h-3.5 w-3.5 text-[#1A63F5]" />
              Redeem Wallet Cash &amp; Alpha Coins
            </span>
            <Link
              href="/profile/wallet"
              className="text-[10px] font-black text-[#1A63F5] hover:underline"
            >
              View Passbook →
            </Link>
          </div>

          {/* Wallet Cash Toggle */}
          {walletCash > 0 && (
            <label
              className={`flex items-start justify-between gap-3 rounded-xl border p-3 transition ${
                redemption.walletCashEligible
                  ? useWalletCash
                    ? "border-[#1A63F5] bg-[#EFF6FF] cursor-pointer"
                    : "border-[#DCEBFF] bg-[#F8FAFC] hover:border-[#93C5FD] cursor-pointer"
                  : "border-[#E2E8F0] bg-[#F8FAFC] opacity-70 cursor-not-allowed"
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <input
                  type="checkbox"
                  checked={useWalletCash && redemption.walletCashEligible}
                  disabled={!redemption.walletCashEligible}
                  onChange={(e) => onToggleWalletCash(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#1A63F5] cursor-pointer disabled:cursor-not-allowed"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Wallet className="h-3.5 w-3.5 text-[#1A63F5] shrink-0" />
                    <span className="text-xs font-black text-[#111827]">
                      Use Wallet Cash (₹{walletCash.toLocaleString("en-IN")} available)
                    </span>
                  </div>
                  {redemption.walletCashEligible ? (
                    <p className="text-[10px] font-semibold text-[#15803D] mt-0.5 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      Save ₹{redemption.maxWalletCashAllowed} on this order
                    </p>
                  ) : (
                    <p className="text-[10px] font-semibold text-[#64748B] mt-0.5 flex items-center gap-1">
                      <Lock className="h-3 w-3 shrink-0" />
                      {redemption.walletCashBlockedReason}
                    </p>
                  )}
                </div>
              </div>

              {redemption.walletCashUsed > 0 && (
                <span className="shrink-0 rounded-lg bg-[#1A63F5] px-2 py-0.5 text-[10px] font-black text-white">
                  -₹{redemption.walletCashUsed}
                </span>
              )}
            </label>
          )}

          {/* Alpha Coins Toggle (Allowed BOTH standalone AND alongside Friend Coupon!) */}
          {alphaCoins > 0 && (
            <label
              className={`flex items-start justify-between gap-3 rounded-xl border p-3 transition ${
                redemption.alphaCoinsEligible
                  ? useAlphaCoins
                    ? "border-[#1A63F5] bg-[#EFF6FF] cursor-pointer"
                    : "border-[#DCEBFF] bg-[#F8FAFC] hover:border-[#93C5FD] cursor-pointer"
                  : "border-[#E2E8F0] bg-[#F8FAFC] opacity-70 cursor-not-allowed"
              }`}
            >
              <div className="flex items-start gap-2.5 min-w-0">
                <input
                  type="checkbox"
                  checked={useAlphaCoins && redemption.alphaCoinsEligible}
                  disabled={!redemption.alphaCoinsEligible}
                  onChange={(e) => onToggleAlphaCoins(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded accent-[#1A63F5] cursor-pointer disabled:cursor-not-allowed"
                />
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <Coins className="h-3.5 w-3.5 text-[#1A63F5] shrink-0" />
                    <span className="text-xs font-black text-[#111827]">
                      Use Alpha Coins ({alphaCoins.toLocaleString("en-IN")} Coins = ₹
                      {Math.floor(alphaCoins / Math.max(1, coinsPerRupee))})
                    </span>
                  </div>
                  {redemption.alphaCoinsEligible ? (
                    <p className="text-[10px] font-semibold text-[#15803D] mt-0.5 flex items-center gap-1">
                      <CheckCircle2 className="h-3 w-3 shrink-0" />
                      Redeem {redemption.maxAlphaCoinsAllowed} Coins for extra ₹
                      {redemption.maxAlphaCoinsRupeesAllowed} OFF!
                    </p>
                  ) : (
                    <p className="text-[10px] font-semibold text-[#64748B] mt-0.5 flex items-center gap-1">
                      <Lock className="h-3 w-3 shrink-0" />
                      {redemption.alphaCoinsBlockedReason}
                    </p>
                  )}
                </div>
              </div>

              {redemption.alphaCoinsDiscountRupees > 0 && (
                <span className="shrink-0 rounded-lg bg-[#15803D] px-2 py-0.5 text-[10px] font-black text-white">
                  -₹{redemption.alphaCoinsDiscountRupees}
                </span>
              )}
            </label>
          )}
        </div>
      )}
    </div>
  );
}
