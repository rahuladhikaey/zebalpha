"use client";

import Link from "next/link";
import { X, Home, User, UserCheck, Package, Heart, Zap, MapPin } from "lucide-react";
import { useZebQuick } from "@/context/ZebQuickContext";

export function ZebQuickDrawer({
  isOpen,
  onClose,
}: {
  isOpen: boolean;
  onClose: () => void;
}) {
  const { pincode, serviceability } = useZebQuick();

  if (!isOpen) return null;

  const menuItems = [
    { label: "ZebAlpha Home", href: "/", icon: Home, badge: "Main App" },
    { label: "Account", href: "/zeb-quick/account", icon: User },
    { label: "View Profile", href: "/zeb-quick/account#profile", icon: UserCheck },
    { label: "My Orders", href: "/zeb-quick/orders", icon: Package },
  ];

  return (
    <div className="fixed inset-0 z-50 flex">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-black/50 backdrop-blur-xs"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Drawer Panel */}
      <aside className="relative z-10 flex h-full w-72 max-w-[82vw] flex-col bg-white shadow-2xl">
        {/* Top Brand Header */}
        <div
          data-photo-overlay="true"
          style={{
            background: "linear-gradient(135deg, #1A63F5 0%, #0EA5E9 100%)",
          }}
          className="px-4 py-4 text-white pt-[max(env(safe-area-inset-top),1rem)]"
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="inline-flex items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-xs font-black text-[#1A63F5] shadow-xs">
                <Zap className="h-3.5 w-3.5 fill-[#0C831F] text-[#0C831F]" />
                ZebQuick
              </span>
              <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[10px] font-extrabold uppercase tracking-wider text-[#15803D]">
                5–6 Hr Express
              </span>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close Menu"
              className="rounded-full bg-white/20 p-1.5 text-white hover:bg-white/30 cursor-pointer"
            >
              <X className="h-4 w-4" />
            </button>
          </div>

          <div className="mt-3 flex items-center gap-1.5 rounded-xl bg-white/18 px-3 py-1.5 text-[11px] font-bold text-white">
            <MapPin className="h-3.5 w-3.5 shrink-0 text-[#BBF7D0]" />
            <span className="truncate">
              {serviceability.serviceable
                ? `${serviceability.areaName} (${pincode})`
                : `Pincode ${pincode} • Coming Soon`}
            </span>
          </div>
        </div>

        {/* Navigation Links */}
        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {menuItems.map((item) => {
            const Icon = item.icon;
            return (
              <Link
                key={item.label}
                href={item.href}
                onClick={onClose}
                className="flex items-center justify-between rounded-2xl px-3.5 py-3 text-sm font-bold text-[#0B1F3A] transition hover:bg-[#EFF8FF] hover:text-[#1A63F5]"
              >
                <div className="flex items-center gap-3">
                  <Icon className="h-4.5 w-4.5 text-[#1A63F5]" />
                  <span>{item.label}</span>
                </div>
                {item.badge && (
                  <span
                    data-photo-overlay="true"
                    style={{ color: "#FFFFFF" }}
                    className="rounded-full bg-[#1A63F5] px-2 py-0.5 text-[10px] font-extrabold text-white"
                  >
                    {item.badge}
                  </span>
                )}
              </Link>
            );
          })}
        </nav>

        <div className="border-t border-neutral-100 p-4 text-center text-[11px] font-semibold text-neutral-400">
          ZebQuick Quick Commerce • Powered by ZebAlpha
        </div>
      </aside>
    </div>
  );
}
