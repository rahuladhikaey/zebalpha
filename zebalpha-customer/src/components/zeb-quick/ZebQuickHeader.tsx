"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  User,
  ArrowLeft,
  Menu,
  Search,
  Mic,
  ChevronDown,
  X,
  ShoppingBag,
  Shirt,
  Watch,
  HeartHandshake,
  Package,
} from "lucide-react";
import { useZebQuick } from "@/context/ZebQuickContext";
import { ZebQuickDrawer } from "@/components/zeb-quick/ZebQuickDrawer";

function getMainCategoryIcon(name: string) {
  const n = name.toLowerCase();
  if (n.includes("women")) return ShoppingBag;
  if (n.includes("innerwear")) return HeartHandshake;
  if (n.includes("dailywear") || n.includes("men")) return Shirt;
  if (n.includes("accessor")) return Watch;
  return Package;
}

export function ZebQuickHeader() {
  const pathname = usePathname();
  const router = useRouter();
  const {
    pincode,
    locationLabel,
    serviceability,
    setLocationModalOpen,
    searchQuery,
    setSearchQuery,
    selectedMainCategory,
    setSelectedMainCategory,
    mainCategories,
    subcategories,
  } = useZebQuick();
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [placeholderIdx, setPlaceholderIdx] = useState(0);
  const [listeningVoice, setListeningVoice] = useState(false);

  const searchHints = useMemo(() => {
    const dynamicNames = subcategories
      .map((s) => String(s.name || "").trim().toLowerCase())
      .filter(Boolean);
    const list = dynamicNames.length > 0
      ? Array.from(new Set(dynamicNames)).slice(0, 12)
      : ["bras", "vest", "track pants", "bermudas", "briefs", "socks"];
    return list;
  }, [subcategories]);

  useEffect(() => {
    if (searchQuery.trim()) return;
    const timer = window.setInterval(() => {
      setPlaceholderIdx((prev) => (prev + 1) % searchHints.length);
    }, 2400);
    return () => window.clearInterval(timer);
  }, [searchHints.length, searchQuery]);

  const handleVoiceSearch = () => {
    if (typeof window === "undefined") return;
    const SR = (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    if (!SR) return;
    try {
      const recognition = new SR();
      recognition.lang = "en-IN";
      recognition.interimResults = false;
      recognition.maxAlternatives = 1;
      setListeningVoice(true);
      recognition.onresult = (event: any) => {
        const transcript = event?.results?.[0]?.[0]?.transcript || "";
        if (transcript) setSearchQuery(transcript.trim());
        setListeningVoice(false);
      };
      recognition.onerror = () => setListeningVoice(false);
      recognition.onend = () => setListeningVoice(false);
      recognition.start();
    } catch {
      setListeningVoice(false);
    }
  };

  const isGoHome = pathname === "/zeb-quick";
  const isCategoriesPage = pathname === "/zeb-quick/categories";
  const activeMainObj = mainCategories.find((m) => m.name === selectedMainCategory);
  const rawThemeColor =
    isGoHome && selectedMainCategory !== "All" && activeMainObj?.theme_color
      ? String(activeMainObj.theme_color).trim()
      : "";
  const isLegacyBlueOrYellowTheme =
    !rawThemeColor ||
    /^#(f8cb46|facc15|fde047|fef08a|fef9c3|eab308|f59e0b|fbbf24|fcd34d|8cd6ff|ade2ff|c9eeff|1a63f5|0ea5e9|38bdf8)/i.test(rawThemeColor);
  const customThemeColor = isLegacyBlueOrYellowTheme ? null : rawThemeColor;
  const isDarkTheme = customThemeColor?.toLowerCase() === "#1e293b";

  const topRowBackground = customThemeColor
    ? `linear-gradient(180deg, ${customThemeColor}, ${customThemeColor}e6)`
    : "linear-gradient(180deg, #FFE484 0%, #FFD29D 58%, #FFE7CE 100%)";
  const stickyHeaderBackground = customThemeColor
    ? `linear-gradient(180deg, ${customThemeColor}e6, ${customThemeColor}70 45%, #FFFFFF)`
    : "linear-gradient(180deg, #FFE7CE 0%, #FFF6EC 52%, #FFFFFF 100%)";

  const handleBack = () => {
    if (typeof window !== "undefined" && window.history.length > 1) {
      router.back();
    } else {
      router.push("/zeb-quick");
    }
  };

  return (
    <>
      {/* Non-sticky Top Delivery ETA + Account Row (scrolls up on scroll) */}
      <div
        className={`w-full pt-[max(env(safe-area-inset-top),0.5rem)] transition-colors duration-300 ${
          isDarkTheme ? "text-white" : "text-[#231814]"
        }`}
        style={{
          background: topRowBackground,
        }}
      >
        <div className="mx-auto max-w-5xl px-3.5 pt-2 pb-1.5">
          <div className="flex items-start justify-between gap-2.5">
            <div className="flex items-start gap-2.5 min-w-0">
              {isGoHome ? (
                <button
                  type="button"
                  onClick={() => setDrawerOpen(true)}
                  aria-label="Open Zebquick Menu"
                  className="mt-1 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#231814] ring-1 ring-[#FC5C2A]/25 shadow-xs transition hover:bg-white active:scale-95 shrink-0 cursor-pointer"
                >
                  <Menu className="h-4.5 w-4.5 stroke-[2.3]" />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={handleBack}
                  aria-label="Go Back"
                  className="mt-1 flex h-9 w-9 items-center justify-center rounded-full bg-white/95 text-[#231814] ring-1 ring-[#FC5C2A]/25 shadow-xs transition hover:bg-white active:scale-95 shrink-0 cursor-pointer"
                >
                  <ArrowLeft className="h-4.5 w-4.5 stroke-[2.3]" />
                </button>
              )}

              <button
                type="button"
                onClick={() => setLocationModalOpen(true)}
                className="flex flex-col text-left min-w-0 cursor-pointer"
              >
                <span className={`text-[11px] font-extrabold tracking-tight leading-none ${isDarkTheme ? "text-white/90" : "text-[#7C2D12]"}`}>
                  Zebquick in
                </span>
                <div className="mt-0.5 flex items-center gap-2">
                  <span className={`text-[22px] font-black tracking-tight leading-none ${isDarkTheme ? "text-white" : "text-[#231814]"}`}>
                    5–6 hours
                  </span>
                  <span
                    data-photo-overlay="true"
                    style={{ backgroundColor: "#FC5C2A", color: "#FFFFFF" }}
                    className="rounded-full px-2.5 py-0.5 text-[10px] font-extrabold text-white shadow-2xs"
                  >
                    Express
                  </span>
                </div>
                <div className={`mt-1 flex items-center gap-1 text-xs font-semibold truncate ${isDarkTheme ? "text-white/85" : "text-[#5C3A21]"}`}>
                  <span className="truncate">
                    {serviceability.loading
                      ? "Detecting location..."
                      : !pincode
                        ? "Select delivery location"
                        : locationLabel
                          ? locationLabel
                          : serviceability.serviceable
                            ? `${serviceability.areaName}, ${serviceability.city || "WB"} (${pincode})`
                            : `Pincode ${pincode} • Coming Soon`}
                  </span>
                  <ChevronDown className={`h-3.5 w-3.5 shrink-0 ${isDarkTheme ? "text-white" : "text-[#FC5C2A]"}`} />
                </div>
              </button>
            </div>

            {/* Top-Right Account Button */}
            <Link
              href="/zeb-quick/account"
              aria-label="Zebquick Account"
              className="mt-1 flex h-10 w-10 items-center justify-center rounded-full bg-white text-[#231814] shadow-sm ring-1 ring-[#FC5C2A]/25 transition active:scale-95 shrink-0"
            >
              <User className="h-5 w-5 stroke-[2.2]" />
            </Link>
          </div>
        </div>
      </div>

      {/* Sticky Search Bar + Horizontal Main Category Strip */}
      {(isGoHome || isCategoriesPage) && (
        <header
          className="sticky top-0 z-40 w-full shadow-[0_2px_12px_rgba(252,92,42,0.07)] transition-colors duration-300"
          style={{
            background: stickyHeaderBackground,
          }}
        >
          <div className="mx-auto max-w-5xl px-3.5 pt-1.5 pb-2">
            <div className="relative flex items-center rounded-2xl border border-[#FDBA8C]/85 bg-white shadow-[0_4px_14px_rgba(252,92,42,0.09)] focus-within:border-[#FC5C2A]">
              <Search className="ml-3.5 h-4.5 w-4.5 shrink-0 text-[#FC5C2A] stroke-[2.25]" />
              <div className="relative flex-1 min-w-0">
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  aria-label="Search Zebquick products"
                  className="w-full bg-transparent py-2.5 pl-2.5 pr-2 text-sm font-medium text-[#231814] focus:outline-none"
                />
                {!searchQuery && (
                  <div className="pointer-events-none absolute inset-y-0 left-2.5 right-2 flex items-center overflow-hidden text-sm font-medium text-[#8A7366]">
                    <span className="shrink-0">Search&nbsp;&ldquo;</span>
                    <span
                      key={placeholderIdx}
                      className="inline-block truncate animate-[zebSearchRoll_0.38s_ease-out]"
                    >
                      {searchHints[placeholderIdx % searchHints.length]}
                    </span>
                    <span className="shrink-0">&rdquo;</span>
                  </div>
                )}
              </div>
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery("")}
                  aria-label="Clear search"
                  className="mr-1 flex h-7 w-7 items-center justify-center rounded-full text-[#8A7366] hover:bg-[#FFF4EC] cursor-pointer"
                >
                  <X className="h-4 w-4" />
                </button>
              )}
              <div className="h-5 w-px bg-[#FFE4D1] shrink-0" />
              <button
                type="button"
                onClick={handleVoiceSearch}
                aria-label="Voice search"
                className={`flex h-9 w-10 items-center justify-center shrink-0 transition cursor-pointer ${
                  listeningVoice ? "text-[#FC5C2A] animate-pulse" : "text-[#7C2D12] hover:text-[#FC5C2A]"
                }`}
              >
                <Mic className="h-4.5 w-4.5 stroke-[2.1]" />
              </button>
            </div>
            <style>{`
              @keyframes zebSearchRoll {
                0% { opacity: 0; transform: translateY(10px); }
                100% { opacity: 1; transform: translateY(0); }
              }
            `}</style>
          </div>

        {/* Horizontal Main Category Strip */}
        {isGoHome && (
          <div className="mx-auto max-w-5xl border-t border-[#FFE2CC]/80 bg-gradient-to-b from-[#FFF8F2]/85 to-white px-2 pt-2">
            <div className="flex items-end gap-4 overflow-x-auto no-scrollbar px-2">
              <button
                type="button"
                onClick={() => setSelectedMainCategory("All")}
                className={`flex flex-col items-center gap-1 pb-2 border-b-[2.5px] transition shrink-0 cursor-pointer ${
                  selectedMainCategory === "All"
                    ? "border-[#FC5C2A] text-[#E54816]"
                    : "border-transparent text-[#6E5648] hover:text-[#231814]"
                }`}
              >
                <div
                  className={`flex h-9 w-9 items-center justify-center rounded-xl transition ${
                    selectedMainCategory === "All"
                      ? "bg-[#FFF0C2] ring-1 ring-[#FDBA8C] text-[#EA580C]"
                      : "bg-[#FFF7F0] text-[#5C463A]"
                  }`}
                >
                  <ShoppingBag className="h-4.5 w-4.5 stroke-[2.2]" />
                </div>
                <span className="text-[11px] font-extrabold leading-none whitespace-nowrap">All</span>
              </button>

              {mainCategories.map((mc) => {
                const active = selectedMainCategory === mc.name;
                const IconComp = getMainCategoryIcon(mc.name);
                return (
                  <button
                    key={mc.id || mc.name}
                    type="button"
                    onClick={() => setSelectedMainCategory(mc.name)}
                    className={`flex flex-col items-center gap-1 pb-2 border-b-[2.5px] transition shrink-0 cursor-pointer ${
                      active
                        ? "border-[#FC5C2A] text-[#E54816]"
                        : "border-transparent text-[#6E5648] hover:text-[#231814]"
                    }`}
                  >
                    <div
                      className={`flex h-9 w-9 items-center justify-center overflow-hidden rounded-xl transition ${
                        active
                          ? "bg-[#FFF0C2] ring-1 ring-[#FDBA8C] text-[#EA580C]"
                          : "bg-[#FFF7F0] text-[#5C463A]"
                      }`}
                    >
                      {mc.image_url ? (
                        <img src={mc.image_url} alt={mc.name} className="h-full w-full object-cover" />
                      ) : (
                        <IconComp className="h-4.5 w-4.5 stroke-[2]" />
                      )}
                    </div>
                    <span className={`text-[11px] leading-none whitespace-nowrap ${active ? "font-extrabold" : "font-bold"}`}>
                      {mc.name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        )}
      </header>
      )}

      {/* 3-Bar Mobile Drawer */}
      <ZebQuickDrawer isOpen={drawerOpen} onClose={() => setDrawerOpen(false)} />
    </>
  );
}
