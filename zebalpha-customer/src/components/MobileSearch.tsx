"use client";

import { useRouter } from "next/navigation";
import { useState, useEffect, useRef } from "react";
import dynamicImport from "next/dynamic";
import { Search, ArrowRight, Mic, Store, ShieldCheck } from "lucide-react";
import Image from "next/image";
import Link from "next/link";
import { useSearchProducts, useStoreSearch } from "@/hooks/useCatalogQueries";
import { trackRecommendationEvent } from "@/lib/recommendationClient";
import { useOfficialTheme } from "@/lib/platform";
import { useVoiceSearch, VoiceSearchSheet } from "@/components/VoiceSearchSheet";
import { useExperienceTheme } from "@/context/ExperienceThemeContext";

const ShopQrScannerModal = dynamicImport(
  () => import("@/components/ShopQrScannerModal").then((mod) => mod.ShopQrScannerModal),
  { ssr: false }
);

function QrScannerGlyph({ className = "h-6 w-6" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      aria-hidden="true"
    >
      {/* 4 Rounded Viewfinder Corners */}
      <path d="M3 7V5a2 2 0 0 1 2-2h2" />
      <path d="M17 3h2a2 2 0 0 1 2 2v2" />
      <path d="M21 17v2a2 2 0 0 1-2 2h-2" />
      <path d="M7 21H5a2 2 0 0 1-2-2v-2" />
      {/* Mini QR Squares Inside */}
      <rect x="7" y="7" width="4" height="4" rx="0.8" />
      <rect x="13" y="7" width="4" height="4" rx="0.8" />
      <rect x="7" y="13" width="4" height="4" rx="0.8" />
      <path d="M13 13h1.5v1.5H13z" fill="currentColor" stroke="none" />
      <path d="M15.5 13H17v1.5h-1.5z" fill="currentColor" stroke="none" />
      <path d="M13 15.5h1.5V17H13z" fill="currentColor" stroke="none" />
      <path d="M15.5 15.5H17V17h-1.5z" fill="currentColor" stroke="none" />
    </svg>
  );
}

const searchItems = ["T-Shirts, Hoodies, Shoes", "Oversized Tees", "Polos", "Streetwear", "Joggers"];

export function MobileSearch({ className }: { className?: string } = {}) {
  const router = useRouter();
  const isNativeApp = useOfficialTheme();
  const { experience, isFestivalOverride } = useExperienceTheme();
  const t = experience.themeTokens;
  const [index, setIndex] = useState(0);
  const [inputValue, setInputValue] = useState("");
  const [isOpen, setIsOpen] = useState(false);
  const [isQrScannerOpen, setIsQrScannerOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  const navigateWithQuery = (query: string, translatedHint?: string) => {
    const clean = query.trim();
    setIsOpen(false);
    if (!clean) {
      router.push(`/products`);
      return;
    }
    setInputValue(clean);
    if (clean.length >= 2) {
      trackRecommendationEvent({
        eventType: "product_searched",
        searchQuery: translatedHint || clean,
      }).catch(() => {});
    }
    const qs = new URLSearchParams({ search: clean });
    if (translatedHint && translatedHint.toLowerCase() !== clean.toLowerCase()) {
      qs.set("vq", translatedHint);
    }
    router.push(`/products?${qs.toString()}`);
  };

  const voiceSearch = useVoiceSearch({
    onResult: (spokenQuery, translatedHint) => {
      navigateWithQuery(spokenQuery, translatedHint);
    },
  });
  const isListening = voiceSearch.status === "listening" || voiceSearch.status === "starting";

  // TanStack Query L1 + Redis L2 debounced live search hook (300ms debounce)
  const { data: searchResults = [], isLoading } = useSearchProducts(inputValue);
  const { data: storeSearchData } = useStoreSearch(inputValue, {
    includeProducts: false,
    logSearch: false,
  });
  const matchedStores = storeSearchData?.matchedStores || [];

  // Close dropdown on outside click
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  useEffect(() => {
    const interval = setInterval(() => {
      setIndex((prev) => (prev + 1) % searchItems.length);
    }, 1500);
    return () => clearInterval(interval);
  }, []);

  const handleSearch = (e?: React.KeyboardEvent<HTMLInputElement>) => {
    if (e && e.key !== "Enter") return;
    navigateWithQuery(inputValue);
  };

  const hasResults = Array.isArray(searchResults) && searchResults.length > 0;

  if (isNativeApp) {
    return (
      <div ref={containerRef} className={className || "relative flex w-full flex-col min-h-[50px]"}>
        <div className="flex w-full items-center gap-2">
          <div
            style={
              isFestivalOverride
                ? {
                    backgroundColor: t.searchBarBg || "#FFFFFF",
                    borderColor: t.borderColor || t.accentColor,
                  }
                : undefined
            }
            className="relative flex flex-1 min-w-0 h-[50px] items-center rounded-full border-[1.5px] border-[#93C5FD] bg-[#FFFFFF] pl-4 pr-2 shadow-[0_6px_18px_rgba(26,99,245,0.10),inset_0_1px_0_rgba(255,255,255,0.95)] transition-all focus-within:border-[#0284C7] focus-within:shadow-[0_6px_22px_rgba(184,128,12,0.2)]"
          >
            <Search
              style={isFestivalOverride ? { color: t.primaryColor } : undefined}
              className="mr-2.5 h-5 w-5 text-[#14120F] flex-shrink-0 stroke-[2.2]"
            />

            <div className="relative flex-1 h-7 overflow-hidden flex items-center">
              {!inputValue &&
                searchItems.map((item, i) => {
                  const isActive = i === index;
                  const isPrev = i === (index - 1 + searchItems.length) % searchItems.length;

                  return (
                    <div
                      key={item}
                      className={`absolute left-0 w-full transition-all duration-500 ease-in-out pointer-events-none truncate ${
                        isActive
                          ? "opacity-100 translate-y-0"
                          : isPrev
                            ? "opacity-0 -translate-y-4"
                            : "opacity-0 translate-y-4"
                      }`}
                    >
                      <span className="text-[#475569] text-[13.5px] font-medium tracking-tight">
                        Search for {item}...
                      </span>
                    </div>
                  );
                })}

              <input
                ref={inputRef}
                id="mobile-search"
                aria-label="Search clothing items"
                type="text"
                value={inputValue}
                onChange={(e) => {
                  setInputValue(e.target.value);
                  setIsOpen(true);
                }}
                onFocus={() => setIsOpen(true)}
                onKeyDown={handleSearch}
                className="w-full bg-transparent text-[14px] font-semibold text-[#14120F] outline-none relative z-10 pr-2"
              />
            </div>

            {/* Right Action: Go + Voice Search Mic */}
            <div className="flex items-center gap-1 shrink-0 pl-1">
              {inputValue.trim().length > 0 && (
                <button
                  type="button"
                  onClick={() => handleSearch()}
                  data-photo-overlay={isFestivalOverride ? "true" : undefined}
                  style={
                    isFestivalOverride
                      ? {
                          backgroundColor: t.primaryButtonBg,
                          color: t.primaryButtonText,
                        }
                      : undefined
                  }
                  className="mr-1 px-3 py-1 rounded-full bg-gradient-to-r from-[#DBEAFE] to-[#1A63F5] text-[11px] font-black text-[#111111] shadow-sm active:scale-95 cursor-pointer"
                >
                  Go
                </button>
              )}
              <button
                type="button"
                onClick={voiceSearch.openVoiceSearch}
                aria-label={isListening ? "Listening for voice search" : "Voice Search"}
                style={isFestivalOverride && !isListening ? { color: t.primaryColor } : undefined}
                className={`flex h-9 w-9 items-center justify-center rounded-full transition-all active:scale-90 cursor-pointer ${
                  isListening
                    ? "bg-gradient-to-br from-[#38BDF8] to-[#1A63F5] text-[#111111] animate-pulse shadow-sm"
                    : "text-[#14120F] hover:bg-[#EFF8FF]"
                }`}
              >
                <Mic className="h-[19px] w-[19px] stroke-[2.1]" />
              </button>
            </div>
          </div>

          {/* Seller Shop QR Scanner Button beside Search Bar */}
          <button
            type="button"
            onClick={() => setIsQrScannerOpen(true)}
            aria-label="Scan Seller Shop QR Code"
            title="Scan Seller Shop QR"
            data-photo-overlay="true"
            style={
              isFestivalOverride
                ? {
                    backgroundColor: t.primaryButtonBg || "#1A63F5",
                    color: t.primaryButtonText || "#FFFFFF",
                  }
                : {
                    background: "linear-gradient(135deg, #2563EB 0%, #1A63F5 55%, #1D4ED8 100%)",
                    color: "#FFFFFF",
                  }
            }
            className="flex h-[50px] w-[50px] shrink-0 items-center justify-center rounded-2xl border border-white/80 text-white shadow-[0_6px_16px_rgba(26,99,245,0.28)] transition-all hover:brightness-105 active:scale-95 cursor-pointer"
          >
            <QrScannerGlyph className="h-[23px] w-[23px] text-white" />
          </button>
        </div>

        <VoiceSearchSheet controller={voiceSearch} isNativeApp={true} />
        {isQrScannerOpen && (
          <ShopQrScannerModal
            isOpen={isQrScannerOpen}
            onClose={() => setIsQrScannerOpen(false)}
          />
        )}

        {isOpen && inputValue.trim().length > 0 && (
          <div className="absolute top-full left-0 right-0 mt-2 bg-[#FFFFFF] border border-[#93C5FD] rounded-2xl shadow-[0_18px_40px_rgba(140,95,12,0.18)] overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
            <div className="p-2.5 border-b border-[#E0F2FE] flex items-center justify-between text-[11px] text-[#475569]">
              <span className="flex items-center gap-1 font-bold">
                Suggestions
              </span>
              {isLoading && <span className="text-[#1A63F5] animate-pulse">Loading...</span>}
            </div>

            <div className="max-h-72 overflow-y-auto divide-y divide-[#E0F2FE]">
              {matchedStores.length > 0 && (
                <div className="bg-[#EFF6FF]/90 p-2 space-y-1.5">
                  <p className="px-1 text-[10px] font-black uppercase tracking-wider text-[#1A63F5] flex items-center gap-1">
                    <Store className="w-3 h-3" /> Verified Official Stores
                  </p>
                  {matchedStores.map((st) => (
                    <Link
                      key={st.id}
                      href={`/store/${st.store_slug}`}
                      onClick={() => setIsOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl border border-[#BAE6FD] bg-white p-2 hover:bg-[#FFFFFF] transition-colors"
                    >
                      <div className="h-8 w-8 rounded-lg overflow-hidden bg-[#EFF8FF] border border-[#BAE6FD] flex items-center justify-center shrink-0 text-[#1A63F5]">
                        {st.business_logo_url ? (
                          <img src={st.business_logo_url} alt={st.business_name} className="h-full w-full object-cover" />
                        ) : (
                          <Store className="w-3.5 h-3.5" />
                        )}
                      </div>
                      <div className="flex-1 min-w-0">
                        <p className="text-xs font-black text-[#14120F] truncate flex items-center gap-1">
                          <span className="truncate">{st.business_name}</span>
                          <ShieldCheck className="w-3 h-3 text-emerald-600 shrink-0" />
                        </p>
                        <p className="text-[10px] font-semibold text-[#475569] truncate">
                          Visit Official Mini-Storefront
                        </p>
                      </div>
                      <ArrowRight className="w-3.5 h-3.5 text-[#1A63F5] shrink-0" />
                    </Link>
                  ))}
                </div>
              )}
              {hasResults ? (
                searchResults.slice(0, 4).map((prod: { id: string; name: string; price: number; image_url?: string; thumbnail_url?: string }) => (
                  <Link
                    key={prod.id}
                    href={`/products/${prod.id}`}
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-2.5 p-2.5 hover:bg-[#E0F2FE] transition-colors group"
                  >
                    <div className="relative w-8 h-8 rounded-md overflow-hidden bg-[#E0F2FE] flex-shrink-0 border border-[#BAE6FD]">
                      <Image
                        src={prod.image_url || prod.thumbnail_url || "/placeholder.png"}
                        alt={prod.name}
                        fill
                        className="object-cover"
                      />
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-[#14120F] truncate">{prod.name}</p>
                      <p className="text-[10px] text-[#475569] font-bold">₹{prod.price}</p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-[#1A63F5]" />
                  </Link>
                ))
              ) : !isLoading && matchedStores.length === 0 ? (
                <div className="p-3 text-center text-xs text-[#475569]">No items matching &quot;{inputValue}&quot;</div>
              ) : null}
            </div>

            <button
              onClick={() => handleSearch()}
              className="w-full p-2.5 bg-[#F0F9FF] text-center text-[11px] font-black text-[#14120F] uppercase tracking-wider hover:bg-[#DBEAFE] transition-colors border-t border-[#E0F2FE]"
            >
              See all for &quot;{inputValue}&quot; →
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div ref={containerRef} className={className || "relative flex w-full flex-col min-h-[54px]"}>
      <div className="flex w-full items-center gap-2">
        <div className="relative flex flex-1 min-w-0 h-[56px] sm:h-[58px] items-center rounded-full border-[2px] border-amber-400/95 bg-black/95 pl-4 pr-2 shadow-[0_0_24px_rgba(251,191,36,0.5),inset_0_0_14px_rgba(245,158,11,0.18)] transition-all focus-within:border-amber-300 focus-within:shadow-[0_0_30px_rgba(251,191,36,0.7)]">
        {/* Specular golden edge highlights */}
        <div className="absolute inset-x-8 -top-[1px] h-[1.5px] bg-gradient-to-r from-transparent via-amber-200 to-transparent pointer-events-none" />
        <div className="absolute inset-x-12 -bottom-[1px] h-[1px] bg-gradient-to-r from-transparent via-amber-400/50 to-transparent pointer-events-none" />

        <Search className="mr-3 h-5 w-5 sm:h-6 sm:w-6 text-amber-400 flex-shrink-0 stroke-[2.4]" />
        
        <div className="relative flex-1 h-7 overflow-hidden flex items-center">
          {!inputValue && searchItems.map((item, i) => {
            const isActive = i === index;
            const isPrev = i === (index - 1 + searchItems.length) % searchItems.length;
            
            return (
              <div
                key={item}
                className={`absolute left-0 w-full transition-all duration-500 ease-in-out pointer-events-none ${
                  isActive 
                    ? "opacity-100 translate-y-0" 
                    : isPrev
                      ? "opacity-0 -translate-y-4"
                      : "opacity-0 translate-y-4"
                }`}
              >
                <span className="text-zinc-300 text-[15px] sm:text-base font-normal tracking-wide">
                  Search &quot;{item}&quot;
                </span>
              </div>
            );
          })}
          
          <input 
            ref={inputRef}
            id="mobile-search"
            aria-label="Search clothing items"
            type="text" 
            value={inputValue}
            onChange={(e) => {
              setInputValue(e.target.value);
              setIsOpen(true);
            }}
            onFocus={() => setIsOpen(true)}
            onKeyDown={handleSearch}
            className="w-full bg-transparent text-[15px] sm:text-base font-medium text-white outline-none relative z-10 pr-2" 
          />
        </div>

        <button
          type="button"
          onClick={voiceSearch.openVoiceSearch}
          aria-label={isListening ? "Listening for voice search" : "Voice Search"}
          className={`flex h-9 w-9 items-center justify-center rounded-full transition-all active:scale-90 cursor-pointer shrink-0 ${
            isListening
              ? "bg-amber-400 text-black animate-pulse shadow-[0_0_12px_rgba(251,191,36,0.65)]"
              : "text-amber-300 hover:bg-amber-500/15"
          }`}
        >
          <Mic className="h-[18px] w-[18px] stroke-[2.1]" />
        </button>

        <button
          type="button"
          onClick={() => handleSearch()}
          className="ml-1.5 px-6 sm:px-7 py-2 sm:py-2.5 rounded-full bg-gradient-to-r from-[#BAE6FD] via-[#38BDF8] to-[#1A63F5] border border-amber-200/90 text-black text-sm sm:text-base font-black uppercase tracking-wider hover:brightness-110 active:scale-95 transition-all shadow-[0_0_18px_rgba(243,188,76,0.65),inset_0_1px_1px_rgba(255,255,255,0.7)] flex items-center justify-center shrink-0 cursor-pointer"
        >
          GO
        </button>
      </div>

        <button
          type="button"
          onClick={() => setIsQrScannerOpen(true)}
          aria-label="Scan Seller Shop QR Code"
          title="Scan Seller Shop QR"
          className="flex h-[56px] w-[56px] sm:h-[58px] sm:w-[58px] shrink-0 items-center justify-center rounded-2xl border-2 border-amber-400/90 bg-black/95 text-amber-300 hover:text-amber-200 active:scale-95 transition-all cursor-pointer"
        >
          <QrScannerGlyph className="h-6 w-6" />
        </button>
      </div>

      <VoiceSearchSheet controller={voiceSearch} isNativeApp={false} />
      {isQrScannerOpen && (
        <ShopQrScannerModal
          isOpen={isQrScannerOpen}
          onClose={() => setIsQrScannerOpen(false)}
        />
      )}

      {/* Live Debounced Search Autocomplete & Preview (Section 11) */}
      {isOpen && inputValue.trim().length > 0 && (
        <div className="absolute top-full left-0 right-0 mt-2 bg-neutral-900 border border-neutral-800 rounded-2xl shadow-2xl overflow-hidden z-50 animate-in fade-in slide-in-from-top-2 duration-200">
          <div className="p-2.5 border-b border-neutral-800/80 flex items-center justify-between text-[11px] text-neutral-400">
            <span className="flex items-center gap-1 font-medium">
              Suggestions
            </span>
            {isLoading && <span className="text-neutral-500 animate-pulse">Loading...</span>}
          </div>

          <div className="max-h-72 overflow-y-auto divide-y divide-neutral-800/50">
            {matchedStores.length > 0 && (
              <div className="bg-zinc-950 p-2 space-y-1.5">
                <p className="px-1 text-[10px] font-black uppercase tracking-wider text-amber-400 flex items-center gap-1">
                  <Store className="w-3 h-3" /> Verified Official Stores
                </p>
                {matchedStores.map((st) => (
                  <Link
                    key={st.id}
                    href={`/store/${st.store_slug}`}
                    onClick={() => setIsOpen(false)}
                    className="flex items-center gap-2.5 rounded-xl border border-amber-400/30 bg-zinc-900 p-2 hover:bg-zinc-800 transition-colors"
                  >
                    <div className="h-8 w-8 rounded-lg overflow-hidden bg-zinc-800 border border-zinc-700 flex items-center justify-center shrink-0 text-amber-400">
                      {st.business_logo_url ? (
                        <img src={st.business_logo_url} alt={st.business_name} className="h-full w-full object-cover" />
                      ) : (
                        <Store className="w-3.5 h-3.5" />
                      )}
                    </div>
                    <div className="flex-1 min-w-0">
                      <p className="text-xs font-bold text-white truncate flex items-center gap-1">
                        <span className="truncate">{st.business_name}</span>
                        <ShieldCheck className="w-3 h-3 text-emerald-400 shrink-0" />
                      </p>
                      <p className="text-[10px] text-amber-300/90 font-medium truncate">
                        Visit Official Mini-Storefront
                      </p>
                    </div>
                    <ArrowRight className="w-3.5 h-3.5 text-amber-400 shrink-0" />
                  </Link>
                ))}
              </div>
            )}
            {hasResults ? (
              searchResults.slice(0, 4).map((prod: any) => (
                <Link
                  key={prod.id}
                  href={`/products/${prod.id}`}
                  onClick={() => setIsOpen(false)}
                  className="flex items-center gap-2.5 p-2.5 hover:bg-neutral-800/60 transition-colors group"
                >
                  <div className="relative w-8 h-8 rounded-md overflow-hidden bg-neutral-800 flex-shrink-0">
                    <Image
                      src={prod.image_url || prod.thumbnail_url || '/placeholder.png'}
                      alt={prod.name}
                      fill
                      className="object-cover"
                    />
                  </div>
                  <div className="flex-1 min-w-0">
                    <p className="text-xs font-semibold text-white truncate group-hover:text-neutral-200">
                      {prod.name}
                    </p>
                    <p className="text-[10px] text-neutral-400 font-medium">
                      ₹{prod.price}
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-neutral-500 group-hover:text-white" />
                </Link>
              ))
            ) : !isLoading && matchedStores.length === 0 ? (
              <div className="p-3 text-center text-xs text-neutral-500">
                No items matching "{inputValue}"
              </div>
            ) : null}
          </div>

          <button
            onClick={() => handleSearch()}
            className="w-full p-2 bg-neutral-950 text-center text-[11px] font-bold text-white uppercase tracking-wider hover:bg-neutral-800 transition-colors border-t border-neutral-800"
          >
            See all for "{inputValue}" →
          </button>
        </div>
      )}
    </div>
  );
}
