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
      <div className="min-h-screen flex items-center justify-center bg-gradient-to-b from-[#F0F9FF] to-white px-4 py-12 text-[#0B1F3A]">
        <div className="w-full max-w-md rounded-3xl border border-[#BAE6FD] bg-white p-8 text-center shadow-[0_8px_28px_rgba(26,99,245,0.08)]">
          <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-[#E0F2FE] text-[#1A63F5]">
            <Smartphone className="h-8 w-8" />
          </div>
          <h1 className="text-xl font-black tracking-tight text-[#0B1F3A]">
            ZebQuick is Android App Exclusive
          </h1>
          <p className="mt-2 text-xs text-slate-600 leading-relaxed">
            ZebQuick 5–6 Hour Express Delivery is only available inside the ZebAlpha Android App, not on the website.
          </p>
          <Link
            href="/"
            data-photo-overlay="true"
            style={{ color: "#FFFFFF" }}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-2xl bg-[#1A63F5] px-5 py-3 text-xs font-extrabold text-white transition hover:bg-[#1552D6]"
          >
            <ArrowLeft className="h-4 w-4" />
            Return to ZebAlpha Website
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-white text-[#0B1F3A] flex flex-col">
      {!isCheckoutRoute && <ZebQuickHeader />}
      <main className={`flex-1 bg-white ${isCheckoutRoute ? "" : "pb-24"}`}>{children}</main>
      {!isCheckoutRoute && <ZebQuickBottomNav />}
    </div>
  );
}
