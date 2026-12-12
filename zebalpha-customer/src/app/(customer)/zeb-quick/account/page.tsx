"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { User, Mail, MapPin, Package, Heart, ShoppingCart, Home, LogOut, LogIn, Zap } from "lucide-react";
import { useAuth } from "@/context/AuthContext";
import { useZebQuick } from "@/context/ZebQuickContext";
import { supabase } from "@/lib/supabaseClient";

export default function ZebQuickAccountPage() {
  const router = useRouter();
  const { user } = useAuth();
  const { pincode, serviceability, setLocationModalOpen, cartCount } = useZebQuick();

  const handleSignOut = async () => {
    await supabase.auth.signOut();
    router.refresh();
  };

  return (
    <div id="profile" className="mx-auto max-w-2xl px-3.5 py-4 space-y-4">
      {/* Account Profile Card */}
      <div className="rounded-3xl border border-[#FFD6B8] bg-white p-5 shadow-[0_4px_18px_rgba(252,92,42,0.06)]">
        <div className="flex items-center gap-3.5">
          <div
            data-photo-overlay="true"
            style={{
              background: "linear-gradient(135deg, #FC5C2A 0%, #FFA629 100%)",
            }}
            className="flex h-14 w-14 items-center justify-center rounded-2xl text-white shadow-sm shrink-0"
          >
            <User className="h-7 w-7" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="inline-flex items-center gap-1 rounded-full bg-[#FFF3CC] border border-[#FACC15]/80 px-2.5 py-0.5 text-[10px] font-black text-[#9A3412]">
              <Zap className="h-2.5 w-2.5 fill-[#FC5C2A] text-[#FC5C2A]" />
              Zebquick Account
            </div>
            <h1 className="mt-1 text-base font-black text-[#231814] truncate">
              {user ? user.user_metadata?.full_name || "Zebquick Member" : "Guest Shopper"}
            </h1>
            {user?.email && (
              <p className="flex items-center gap-1 text-xs text-slate-500 truncate">
                <Mail className="h-3 w-3 shrink-0" />
                <span className="truncate">{user.email}</span>
              </p>
            )}
          </div>
        </div>

        {!user && (
          <div className="mt-4 rounded-2xl bg-[#FFF7EC] border border-[#FFE0C7] p-3.5 flex items-center justify-between gap-3">
            <p className="text-xs font-semibold text-slate-700">
              Sign in once—works across both Zebquick and ZebAlpha.
            </p>
            <Link
              href="/login"
              data-photo-overlay="true"
              style={{ backgroundColor: "#FC5C2A", color: "#FFFFFF" }}
              className="inline-flex items-center gap-1.5 rounded-xl hover:bg-[#E54816] px-4 py-2 text-xs font-black text-white shrink-0"
            >
              <LogIn className="h-3.5 w-3.5" />
              Sign In
            </Link>
          </div>
        )}
      </div>

      {/* Saved Delivery Location */}
      <div className="rounded-3xl border border-[#FFD6B8] bg-white p-4 shadow-[0_4px_18px_rgba(252,92,42,0.06)] flex items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#FFF3CC] text-[#FC5C2A] shrink-0">
            <MapPin className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              Delivery Location
            </p>
            <p className="text-xs font-black text-[#231814] truncate">
              {serviceability.serviceable
                ? `${serviceability.areaName}, ${serviceability.city} (${pincode})`
                : `Pincode ${pincode} (Coming Soon)`}
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setLocationModalOpen(true)}
          className="rounded-xl border border-[#FDBA8C] bg-[#FFF3CC] px-3 py-1.5 text-xs font-extrabold text-[#C2410C] shrink-0 cursor-pointer hover:bg-[#FFE8A3]"
        >
          Change
        </button>
      </div>

      {/* ZebQuick Quick Actions */}
      <div className="rounded-3xl border border-[#FFD6B8] bg-white divide-y divide-[#FFE9D6] overflow-hidden shadow-[0_4px_18px_rgba(252,92,42,0.06)]">
        <Link
          href="/zeb-quick/orders"
          className="flex items-center justify-between px-4 py-3.5 hover:bg-[#FFF7F0] transition"
        >
          <div className="flex items-center gap-3">
            <Package className="h-5 w-5 text-[#FC5C2A]" />
            <div>
              <p className="text-sm font-bold text-[#231814]">My Zebquick Orders</p>
              <p className="text-[11px] text-slate-500">5–6 Hr express order history & tracking</p>
            </div>
          </div>
          <span className="text-xs font-bold text-slate-400">→</span>
        </Link>

        <Link
          href="/zeb-quick/cart"
          className="flex items-center justify-between px-4 py-3.5 hover:bg-[#FFF7F0] transition"
        >
          <div className="flex items-center gap-3">
            <ShoppingCart className="h-5 w-5 text-[#EA580C]" />
            <div>
              <p className="text-sm font-bold text-[#231814]">My Zebquick Cart</p>
              <p className="text-[11px] text-slate-500">{cartCount} items ready for express checkout</p>
            </div>
          </div>
          <span className="text-xs font-bold text-slate-400">→</span>
        </Link>

        <Link
          href="/"
          className="flex items-center justify-between px-4 py-3.5 hover:bg-neutral-50 transition"
        >
          <div className="flex items-center gap-3">
            <Home className="h-5 w-5 text-neutral-700" />
            <div>
              <p className="text-sm font-bold text-neutral-900">Switch to ZebAlpha Home</p>
              <p className="text-[11px] text-neutral-500">Return to Pan-India ZebAlpha marketplace</p>
            </div>
          </div>
          <span className="text-xs font-bold text-neutral-400">→</span>
        </Link>
      </div>

      {user && (
        <button
          type="button"
          onClick={handleSignOut}
          className="flex w-full items-center justify-center gap-2 rounded-2xl border border-rose-200 bg-white py-3 text-xs font-extrabold text-rose-600 hover:bg-rose-50 cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sign Out
        </button>
      )}
    </div>
  );
}
