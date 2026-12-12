"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Smartphone, ArrowLeft } from "lucide-react";
import { useIsNativeApp } from "@/lib/platform";
import { ZebQuickHeader } from "@/components/zeb-quick/ZebQuickHeader";
import { ZebQuickBottomNav } from "@/components/zeb-quick/ZebQuickBottomNav";

export function ZebQuickAppOnlyGuard({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isNativeApp = useIsNativeApp();
  const [mounted, setMounted] = useState(false);
  const isCheckoutRoute = pathname?.startsWith("/zeb-quick/cart");

  useEffect(() => {
    setMounted(true);
  }, []);

  if (!mounted) {
    return <div className="min-h-screen bg-white" />;
  }

  if (!isNativeApp) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-[#FFF8EC] to-white px-4 py-12 text-[#231814]">
        <div className="w-full max-w-md rounded-3xl border border-[#FFD6B8] bg-white p-8 text-center shadow-[0_8px_28px_rgba(252,92,42,0.08)]">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#FFF3CC] text-[#FC5C2A]">
            <Smartphone className="h-8 w-8" />
          </div>
          <h1 className="text-xl font-black tracking-tight text-[#231814]">
            Zebquick is Android App Exclusive
          </h1>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            Zebquick 5–6 Hour Express Delivery is only available inside the Zebquick Android App, not on the website.
          </p>
          <Link
            href="/"
            data-photo-overlay="true"
            style={{ backgroundColor: "#FC5C2A", color: "#FFFFFF" }}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-2xl px-5 py-3 text-xs font-extrabold text-white transition hover:bg-[#E54816]"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to ZebAlpha Website
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-[#231814] flex flex-col">
      {!isCheckoutRoute && <ZebQuickHeader />}
      <main className={`flex-1 bg-white ${isCheckoutRoute ? "" : "pb-24"}`}>{children}</main>
      {!isCheckoutRoute && <ZebQuickBottomNav />}
    </div>
  );
}
