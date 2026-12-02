"use client";

import { useEffect } from "react";

const FRIEND_REF_STORAGE_KEY = "zebalpha_friend_ref_code_v1";
const FRIEND_REF_TTL_MS = 8 * 24 * 60 * 60 * 1000; // Matches 8-day referral coupon validity

interface StoredFriendRef {
  code: string;
  capturedAt: number;
}

export function getStoredFriendReferralCode(): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(FRIEND_REF_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredFriendRef;
    if (!parsed?.code || !parsed?.capturedAt || Date.now() - parsed.capturedAt > FRIEND_REF_TTL_MS) {
      window.localStorage.removeItem(FRIEND_REF_STORAGE_KEY);
      return null;
    }
    return String(parsed.code).trim().toUpperCase();
  } catch {
    return null;
  }
}

export function clearStoredFriendReferralCode() {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(FRIEND_REF_STORAGE_KEY);
  } catch {}
}

/**
 * Silently captures ?fref=CODE from shared customer referral links
 * without interfering with Seller Influencer ?ref= tracking.
 */
export function FriendReferralTracker() {
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const rawCode = (params.get("fref") || params.get("friend_code") || "").trim().toUpperCase();
      if (!rawCode || rawCode.length < 3 || rawCode.length > 32) return;

      const cleanCode = rawCode.replace(/[^A-Z0-9]/g, "");
      if (cleanCode.length < 3) return;

      const payload: StoredFriendRef = {
        code: cleanCode,
        capturedAt: Date.now(),
      };
      window.localStorage.setItem(FRIEND_REF_STORAGE_KEY, JSON.stringify(payload));
      window.sessionStorage.setItem("applied_coupon", cleanCode);
    } catch {
      // Non-fatal
    }
  }, []);

  return null;
}
