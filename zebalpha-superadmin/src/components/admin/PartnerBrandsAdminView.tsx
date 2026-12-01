"use client";

import React, { useEffect, useState, useRef } from "react";
import {
  BadgeCheck,
  Upload,
  Plus,
  Trash2,
  Edit3,
  ChevronLeft,
  ChevronRight,
  Eye,
  EyeOff,
  Save,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Sparkles,
  ExternalLink,
  RefreshCw,
} from "lucide-react";

interface OfficialPartnerBrandItem {
  id: string;
  name: string;
  icon_url: string;
  href: string;
  tile_color?: string;
  badge?: string;
  display_order: number;
  is_active: boolean;
}

interface OfficialPartnerBrandsConfig {
  enabled: boolean;
  title: string;
  show_title: boolean;
  items: OfficialPartnerBrandItem[];
}

const PEDESTAL_PRESETS = [
  { label: "Sky Blue", hex: "#DBEAFE" },
  { label: "Flipkart Pink", hex: "#FCE7F3" },
  { label: "Mint Green", hex: "#DCFCE7" },
  { label: "Lavender", hex: "#EDE9FE" },
  { label: "Ice White", hex: "#F1F5F9" },
  { label: "Royal Tint", hex: "#BFDBFE" },
];

function darkenHex(hex: string, amount = 26): string {
  const clean = /^#[0-9A-Fa-f]{6}$/.test(hex) ? hex.slice(1) : "DBEAFE";
  const r = Math.max(0, parseInt(clean.slice(0, 2), 16) - amount);
  const g = Math.max(0, parseInt(clean.slice(2, 4), 16) - amount);
  const b = Math.max(0, parseInt(clean.slice(4, 6), 16) - amount);
  return `#${r.toString(16).padStart(2, "0")}${g.toString(16).padStart(2, "0")}${b.toString(16).padStart(2, "0")}`;
}

export default function PartnerBrandsAdminView() {
  const [config, setConfig] = useState<OfficialPartnerBrandsConfig>({
    enabled: true,
    title: "Official Partner Brands",
    show_title: false,
    items: [],
  });
  const [availableBrands, setAvailableBrands] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Add / Edit Brand Form State
  const [editingId, setEditingId] = useState<string | null>(null);
  const [brandName, setBrandName] = useState("");
  const [iconUrl, setIconUrl] = useState("");
  const [href, setHref] = useState("");
  const [tileColor, setTileColor] = useState("#DBEAFE");
  const [badge, setBadge] = useState("");
  const [isActive, setIsActive] = useState(true);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadConfig = async () => {
    setLoading(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/partner-brands", { credentials: "include" });
      const json = await res.json();
      if (json.success && json.config) {
        setConfig(json.config);
        setAvailableBrands(Array.isArray(json.availableBrands) ? json.availableBrands : []);
        setHasUnsavedChanges(false);
      } else {
        setStatusMessage({ type: "error", text: json.message || "Failed to load Partner Brands config." });
      }
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err?.message || "Network error loading Partner Brands." });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const resetForm = () => {
    setEditingId(null);
    setBrandName("");
    setIconUrl("");
    setHref("");
    setTileColor("#DBEAFE");
    setBadge("");
    setIsActive(true);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleIconFileUpload = async (file: File) => {
    setUploading(true);
    setStatusMessage(null);
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/admin/partner-brands/upload", {
        method: "POST",
        credentials: "include",
        body: fd,
      });
      const json = await res.json();
      if (!res.ok || !json.success || !json.publicUrl) {
        throw new Error(json.message || "Icon upload failed.");
      }
      setIconUrl(json.publicUrl);
      setStatusMessage({
        type: "success",
        text: `Brand icon uploaded cleanly to ${json.storageProvider || "CDN"}!`,
      });
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err?.message || "Could not upload icon." });
    } finally {
      setUploading(false);
    }
  };

  const handleBrandNameChange = (val: string) => {
    const prevAutoHref = brandName.trim() ? `/products?brand=${encodeURIComponent(brandName.trim())}` : "";
    setBrandName(val);
    if (!href || href === prevAutoHref) {
      setHref(val.trim() ? `/products?brand=${encodeURIComponent(val.trim())}` : "");
    }
  };

  const handleAddOrUpdateBrand = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = brandName.trim();
    const trimmedIcon = iconUrl.trim();
    if (!trimmedName) {
      setStatusMessage({ type: "error", text: "Please enter the official brand name." });
      return;
    }
    if (!trimmedIcon) {
      setStatusMessage({ type: "error", text: "Please upload the official brand icon or paste an image URL." });
      return;
    }

    const finalHref = href.trim() || `/products?brand=${encodeURIComponent(trimmedName)}`;

    setConfig((prev) => {
      let nextItems: OfficialPartnerBrandItem[];
      if (editingId) {
        nextItems = prev.items.map((item) =>
          item.id === editingId
            ? {
                ...item,
                name: trimmedName,
                icon_url: trimmedIcon,
                href: finalHref,
                tile_color: tileColor,
                badge: badge.trim().slice(0, 14),
                is_active: isActive,
              }
            : item
        );
      } else {
        const newItem: OfficialPartnerBrandItem = {
          id: `brand_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          name: trimmedName,
          icon_url: trimmedIcon,
          href: finalHref,
          tile_color: tileColor,
          badge: badge.trim().slice(0, 14),
          display_order: prev.items.length,
          is_active: isActive,
        };
        nextItems = [...prev.items, newItem];
      }

      return {
        ...prev,
        items: nextItems.map((it, idx) => ({ ...it, display_order: idx })),
      };
    });

    setHasUnsavedChanges(true);
    setStatusMessage({
      type: "success",
      text: editingId
        ? `Updated "${trimmedName}". Click "Save & Publish Live" to push to homepage!`
        : `Added "${trimmedName}" to strip. Click "Save & Publish Live" to push to homepage!`,
    });
    resetForm();
  };

  const handleEditItem = (item: OfficialPartnerBrandItem) => {
    setEditingId(item.id);
    setBrandName(item.name);
    setIconUrl(item.icon_url);
    setHref(item.href);
    setTileColor(item.tile_color || "#DBEAFE");
    setBadge(item.badge || "");
    setIsActive(item.is_active !== false);
    setStatusMessage(null);
  };

  const handleDeleteItem = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      items: prev.items
        .filter((item) => item.id !== id)
        .map((item, idx) => ({ ...item, display_order: idx })),
    }));
    if (editingId === id) resetForm();
    setHasUnsavedChanges(true);
  };

  const handleToggleItemActive = (id: string) => {
    setConfig((prev) => ({
      ...prev,
      items: prev.items.map((item) =>
        item.id === id ? { ...item, is_active: item.is_active === false } : item
      ),
    }));
    setHasUnsavedChanges(true);
  };

  const handleMoveItem = (index: number, direction: -1 | 1) => {
    const target = index + direction;
    if (target < 0 || target >= config.items.length) return;
    setConfig((prev) => {
      const next = [...prev.items];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return {
        ...prev,
        items: next.map((item, idx) => ({ ...item, display_order: idx })),
      };
    });
    setHasUnsavedChanges(true);
  };

  const handlePublishLive = async () => {
    setSaving(true);
    setStatusMessage(null);
    try {
      const res = await fetch("/api/admin/partner-brands", {
        method: "POST",
        credentials: "include",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ config }),
      });
      const json = await res.json();
      if (!res.ok || !json.success) {
        throw new Error(json.message || "Failed to publish Partner Brands.");
      }
      if (json.config) setConfig(json.config);
      setHasUnsavedChanges(false);
      setStatusMessage({
        type: "success",
        text: json.message || "Official Partner Brands published live to Customer Homepage!",
      });
    } catch (err: any) {
      setStatusMessage({ type: "error", text: err?.message || "Failed to save & publish." });
    } finally {
      setSaving(false);
    }
  };

  const previewItems = config.items.filter((x) => x.is_active !== false);

  return (
    <div className="space-y-6 max-w-6xl mx-auto pb-12">
      {/* Top Action Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 sm:p-6 shadow-sm">
        <div className="flex items-start gap-3.5">
          <div className="h-12 w-12 rounded-2xl bg-gradient-to-br from-[#2563EB] to-[#1D4ED8] text-white flex items-center justify-center shrink-0 shadow-md">
            <BadgeCheck className="h-6 w-6" />
          </div>
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl sm:text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Official Partner Brands Strip
              </h1>
              <span className="rounded-full bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-blue-700 dark:text-blue-300">
                HOMEPAGE • BELOW 1ST ORDER BANNER
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-500 dark:text-zinc-400 mt-1">
              Place official icons of all partner brands active on ZebAlpha in a Flipkart-style 3D pedestal rail right above Custom Studio.
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={loadConfig}
            disabled={loading}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 px-3.5 py-2.5 text-xs font-bold text-slate-700 dark:text-zinc-200 hover:bg-slate-50 dark:hover:bg-zinc-700 transition cursor-pointer"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            Refresh
          </button>

          <button
            type="button"
            onClick={handlePublishLive}
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] hover:brightness-105 px-5 py-2.5 text-xs font-black uppercase tracking-wider text-white shadow-lg shadow-blue-500/25 disabled:opacity-60 transition cursor-pointer"
          >
            {saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
            {saving ? "Publishing..." : hasUnsavedChanges ? "Save & Publish Live *" : "Save & Publish Live"}
          </button>
        </div>
      </div>

      {statusMessage && (
        <div
          className={`flex items-center gap-2.5 rounded-2xl border px-4 py-3 text-xs sm:text-sm font-bold ${
            statusMessage.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-800 dark:bg-emerald-950/40 dark:border-emerald-800 dark:text-emerald-200"
              : "bg-rose-50 border-rose-200 text-rose-800 dark:bg-rose-950/40 dark:border-rose-800 dark:text-rose-200"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="h-4 w-4 shrink-0" />
          ) : (
            <AlertCircle className="h-4 w-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* LIVE FLIPKART-STYLE PREVIEW */}
      <div className="rounded-3xl bg-white border border-slate-200 p-5 sm:p-6 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 mb-4 pb-3 border-b border-slate-100">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[#1A63F5]" />
            <span className="text-xs font-black uppercase tracking-wider text-slate-900">
              Live Customer Homepage Preview (Exact Position: Below 1st Order Banner, Above Custom Studio)
            </span>
          </div>
          <div className="flex items-center gap-4">
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.enabled}
                onChange={(e) => {
                  setConfig((p) => ({ ...p, enabled: e.target.checked }));
                  setHasUnsavedChanges(true);
                }}
                className="h-4 w-4 rounded accent-[#1A63F5]"
              />
              Show Strip Live
            </label>
            <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={config.show_title}
                onChange={(e) => {
                  setConfig((p) => ({ ...p, show_title: e.target.checked }));
                  setHasUnsavedChanges(true);
                }}
                className="h-4 w-4 rounded accent-[#1A63F5]"
              />
              Show Heading
            </label>
          </div>
        </div>

        {config.show_title && (
          <div className="mb-3 max-w-sm">
            <input
              type="text"
              value={config.title}
              onChange={(e) => {
                setConfig((p) => ({ ...p, title: e.target.value }));
                setHasUnsavedChanges(true);
              }}
              placeholder="Section Heading (e.g. Official Partner Brands)"
              className="w-full rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-bold text-slate-900 outline-none focus:border-[#1A63F5]"
            />
          </div>
        )}

        {/* Simulated Pure White Homepage Strip */}
        <div className="rounded-2xl bg-white border border-dashed border-slate-200 p-4">
          {!config.enabled ? (
            <p className="text-center text-xs font-bold text-slate-400 py-6">
              Strip is currently turned OFF — toggle &ldquo;Show Strip Live&rdquo; to display on homepage.
            </p>
          ) : previewItems.length === 0 ? (
            <p className="text-center text-xs font-bold text-slate-400 py-6">
              No active partner brand icons yet. Add your first official brand icon below!
            </p>
          ) : (
            <div>
              {config.show_title && config.title && (
                <div className="mb-2.5 flex items-center gap-1.5">
                  <BadgeCheck className="h-4 w-4 text-[#1A63F5]" />
                  <span className="text-xs font-black uppercase tracking-wider text-[#111827]">
                    {config.title}
                  </span>
                </div>
              )}
              <div className="flex items-start gap-4 overflow-x-auto pb-1">
                {previewItems.map((brand) => {
                  const tileBg = brand.tile_color || "#DBEAFE";
                  const tileLip = darkenHex(tileBg, 26);
                  return (
                    <div
                      key={brand.id}
                      className="flex w-[78px] shrink-0 flex-col items-center select-none"
                    >
                      <div className="relative flex h-[70px] w-[70px] items-center justify-center">
                        <div
                          style={{
                            background: `linear-gradient(180deg, #FFFFFF 0%, ${tileBg} 68%, ${tileBg} 100%)`,
                            boxShadow: `0 4px 0 ${tileLip}, 0 8px 14px rgba(15, 23, 42, 0.11)`,
                            transform: "perspective(160px) rotateX(46deg)",
                          }}
                          className="absolute bottom-[3px] left-1/2 -translate-x-1/2 h-[34px] w-[58px] rounded-[14px] border border-white/80"
                        />
                        <img
                          src={brand.icon_url}
                          alt={brand.name}
                          className="relative z-10 mb-2 h-[52px] w-[52px] object-contain drop-shadow-[0_6px_9px_rgba(15,23,42,0.16)]"
                        />
                        {brand.badge && (
                          <span className="absolute -top-0.5 right-0 z-20 rounded-full bg-[#1A63F5] px-1.5 py-[1px] text-[8px] font-black uppercase text-white">
                            {brand.badge}
                          </span>
                        )}
                      </div>
                      <span className="mt-1 block w-full truncate text-center text-[11.5px] font-bold text-[#111827]">
                        {brand.name}
                      </span>
                    </div>
                  );
                })}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* MAIN TWO-COLUMN WORKSPACE: FORM + BRAND LIST */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        {/* LEFT: ADD / EDIT OFFICIAL BRAND FORM */}
        <form
          onSubmit={handleAddOrUpdateBrand}
          className="lg:col-span-5 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 sm:p-6 shadow-sm space-y-4 h-fit"
        >
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white flex items-center gap-2">
              {editingId ? <Edit3 className="h-4 w-4 text-[#1A63F5]" /> : <Plus className="h-4 w-4 text-[#1A63F5]" />}
              {editingId ? "Edit Partner Brand" : "Add Official Partner Brand"}
            </h2>
            {editingId && (
              <button
                type="button"
                onClick={resetForm}
                className="text-xs font-bold text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
              >
                Cancel Edit
              </button>
            )}
          </div>

          {/* Quick-Pick Existing Live Brands on ZebAlpha */}
          {availableBrands.length > 0 && (
            <div className="space-y-1.5">
              <p className="text-[11px] font-black uppercase tracking-wider text-slate-500 dark:text-zinc-400">
                1-Click Pick Live Brand from Store Catalog
              </p>
              <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                {availableBrands.slice(0, 20).map((b) => (
                  <button
                    key={b}
                    type="button"
                    onClick={() => handleBrandNameChange(b)}
                    className={`rounded-full px-2.5 py-1 text-[11px] font-bold border transition cursor-pointer ${
                      brandName.toLowerCase() === b.toLowerCase()
                        ? "bg-[#1A63F5] text-white border-[#1D4ED8]"
                        : "bg-slate-50 dark:bg-zinc-800 text-slate-700 dark:text-zinc-200 border-slate-200 dark:border-zinc-700 hover:border-[#1A63F5]"
                    }`}
                  >
                    + {b}
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Brand Name */}
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-1.5">
              Official Brand Name *
            </label>
            <input
              type="text"
              value={brandName}
              onChange={(e) => handleBrandNameChange(e.target.value)}
              placeholder="e.g. Crocs, Nike, Puma, ZebAlpha..."
              required
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-sm font-bold text-slate-900 dark:text-white outline-none focus:border-[#1A63F5]"
            />
          </div>

          {/* Official Brand Icon Upload */}
          <div className="space-y-2">
            <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-zinc-300">
              Official Brand Logo / Icon (Transparent PNG / WebP / SVG) *
            </label>

            <div className="flex items-center gap-3">
              {/* Live Mini 3D Preview */}
              <div className="relative flex h-16 w-16 shrink-0 items-center justify-center rounded-2xl border border-slate-200 bg-white overflow-hidden">
                <div
                  style={{
                    background: `linear-gradient(180deg, #FFFFFF 0%, ${tileColor} 68%, ${tileColor} 100%)`,
                    boxShadow: `0 3px 0 ${darkenHex(tileColor, 26)}`,
                    transform: "perspective(140px) rotateX(46deg)",
                  }}
                  className="absolute bottom-1 left-1/2 -translate-x-1/2 h-7 w-12 rounded-xl"
                />
                {iconUrl ? (
                  <img
                    src={iconUrl}
                    alt="Icon preview"
                    className="relative z-10 mb-1.5 h-11 w-11 object-contain drop-shadow"
                  />
                ) : (
                  <Upload className="relative z-10 h-5 w-5 text-slate-400" />
                )}
              </div>

              <div className="flex-1 space-y-1.5">
                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/png,image/webp,image/jpeg,image/svg+xml"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleIconFileUpload(f);
                  }}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={uploading}
                  className="w-full inline-flex items-center justify-center gap-2 rounded-xl border-2 border-dashed border-blue-300 dark:border-blue-700 bg-blue-50/70 dark:bg-blue-950/30 hover:bg-blue-100/70 px-3.5 py-2.5 text-xs font-black text-blue-700 dark:text-blue-300 transition cursor-pointer"
                >
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Upload className="h-4 w-4" />}
                  {uploading ? "Uploading to Cloudinary CDN..." : "Upload Official Logo (PNG/WebP/SVG)"}
                </button>
                <p className="text-[10px] text-slate-500">
                  Max 500 KB • Transparent PNG/WebP looks best floating on the 3D pedestal!
                </p>
              </div>
            </div>

            <input
              type="url"
              value={iconUrl}
              onChange={(e) => setIconUrl(e.target.value)}
              placeholder="Or paste official icon CDN URL (https://...)"
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 outline-none focus:border-[#1A63F5]"
            />
          </div>

          {/* Click Destination URL */}
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-1.5">
              Tap Link / Brand Store URL
            </label>
            <input
              type="text"
              value={href}
              onChange={(e) => setHref(e.target.value)}
              placeholder="/products?brand=Crocs"
              className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3.5 py-2.5 text-xs font-mono font-bold text-slate-800 dark:text-zinc-200 outline-none focus:border-[#1A63F5]"
            />
            <p className="text-[10px] text-slate-500 mt-1">
              Auto-links to <code>/products?brand=BrandName</code> so customers see all products from that brand.
            </p>
          </div>

          {/* 3D Pedestal Base Color */}
          <div>
            <label className="block text-xs font-black uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-1.5">
              3D Pedestal Tile Tint (Flipkart Style Base)
            </label>
            <div className="flex flex-wrap items-center gap-2">
              {PEDESTAL_PRESETS.map((preset) => (
                <button
                  key={preset.hex}
                  type="button"
                  onClick={() => setTileColor(preset.hex)}
                  title={preset.label}
                  className={`flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-[11px] font-bold transition cursor-pointer ${
                    tileColor.toUpperCase() === preset.hex
                      ? "border-[#1A63F5] bg-blue-50 text-blue-800 ring-2 ring-blue-200"
                      : "border-slate-200 dark:border-zinc-700 bg-white dark:bg-zinc-800 text-slate-700 dark:text-zinc-200"
                  }`}
                >
                  <span
                    className="h-3.5 w-3.5 rounded-full border border-slate-300 shrink-0"
                    style={{ backgroundColor: preset.hex }}
                  />
                  {preset.label}
                </button>
              ))}
              <input
                type="color"
                value={tileColor}
                onChange={(e) => setTileColor(e.target.value)}
                aria-label="Custom pedestal color"
                className="h-8 w-10 rounded-lg border border-slate-300 cursor-pointer"
              />
            </div>
          </div>

          {/* Optional Micro Badge + Active Toggle */}
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="block text-[11px] font-black uppercase tracking-wider text-slate-700 dark:text-zinc-300 mb-1">
                Optional Badge
              </label>
              <input
                type="text"
                maxLength={14}
                value={badge}
                onChange={(e) => setBadge(e.target.value)}
                placeholder="e.g. NEW / OFFICIAL"
                className="w-full rounded-xl border border-slate-300 dark:border-zinc-700 bg-white dark:bg-zinc-950 px-3 py-2 text-xs font-bold text-slate-900 dark:text-white outline-none focus:border-[#1A63F5]"
              />
            </div>
            <div className="flex items-end pb-1">
              <label className="inline-flex items-center gap-2 text-xs font-bold text-slate-700 dark:text-zinc-200 cursor-pointer">
                <input
                  type="checkbox"
                  checked={isActive}
                  onChange={(e) => setIsActive(e.target.checked)}
                  className="h-4 w-4 rounded accent-[#1A63F5]"
                />
                Visible on Homepage
              </label>
            </div>
          </div>

          <button
            type="submit"
            disabled={uploading}
            className="w-full py-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 font-black text-xs uppercase tracking-wider hover:opacity-90 transition cursor-pointer flex items-center justify-center gap-2"
          >
            {editingId ? <CheckCircle2 className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
            {editingId ? "Apply Changes to Strip" : "Add Brand Icon to Strip"}
          </button>
        </form>

        {/* RIGHT: CONFIGURED PARTNER BRANDS LIST */}
        <div className="lg:col-span-7 rounded-3xl bg-white dark:bg-zinc-900 border border-slate-200 dark:border-zinc-800 p-5 sm:p-6 shadow-sm space-y-4">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-zinc-800 pb-3">
            <h2 className="text-sm font-black uppercase tracking-wider text-slate-900 dark:text-white">
              Placed Brand Icons ({config.items.length})
            </h2>
            <span className="text-[11px] font-bold text-slate-500">
              Use arrows to set display order left → right
            </span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center py-16 text-slate-400 gap-2 text-xs font-bold">
              <Loader2 className="h-4 w-4 animate-spin" /> Loading Official Partner Brands...
            </div>
          ) : config.items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-200 dark:border-zinc-700 py-14 px-6 text-center space-y-2">
              <BadgeCheck className="h-9 w-9 mx-auto text-blue-400" />
              <p className="text-sm font-black text-slate-800 dark:text-white">
                No Official Brand Icons Added Yet
              </p>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Add your partner brands (like Crocs, ZebAlpha, Nike, Puma, etc.) using the form on the left, then click &ldquo;Save &amp; Publish Live&rdquo;.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {config.items.map((item, idx) => (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-3 transition ${
                    item.is_active === false
                      ? "border-slate-200 dark:border-zinc-800 bg-slate-50/70 dark:bg-zinc-950/40 opacity-60"
                      : "border-slate-200 dark:border-zinc-800 bg-white dark:bg-zinc-950 hover:border-blue-300"
                  }`}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span className="h-6 w-6 rounded-full bg-slate-100 dark:bg-zinc-800 text-[11px] font-black text-slate-600 dark:text-zinc-300 flex items-center justify-center shrink-0">
                      {idx + 1}
                    </span>

                    <div
                      className="h-12 w-12 rounded-xl border border-slate-200 bg-white flex items-center justify-center p-1.5 shrink-0"
                      style={{ backgroundColor: item.tile_color || "#F8FAFC" }}
                    >
                      <img
                        src={item.icon_url}
                        alt={item.name}
                        className="h-full w-full object-contain"
                      />
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5">
                        <p className="text-sm font-black text-slate-900 dark:text-white truncate">
                          {item.name}
                        </p>
                        {item.badge && (
                          <span className="rounded-full bg-blue-600 px-2 py-0.5 text-[9px] font-black uppercase text-white">
                            {item.badge}
                          </span>
                        )}
                        {item.is_active === false && (
                          <span className="rounded-full bg-slate-200 px-2 py-0.5 text-[9px] font-black uppercase text-slate-600">
                            Hidden
                          </span>
                        )}
                      </div>
                      <p className="text-[11px] font-mono text-slate-500 truncate flex items-center gap-1">
                        <ExternalLink className="h-3 w-3 shrink-0" />
                        {item.href}
                      </p>
                    </div>
                  </div>

                  <div className="flex items-center gap-1 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleMoveItem(idx, -1)}
                      disabled={idx === 0}
                      title="Move Left"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronLeft className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleMoveItem(idx, 1)}
                      disabled={idx === config.items.length - 1}
                      title="Move Right"
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 disabled:opacity-30 cursor-pointer"
                    >
                      <ChevronRight className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleToggleItemActive(item.id)}
                      title={item.is_active === false ? "Show on Homepage" : "Hide from Homepage"}
                      className="p-1.5 rounded-lg border border-slate-200 dark:border-zinc-700 hover:bg-slate-100 dark:hover:bg-zinc-800 cursor-pointer"
                    >
                      {item.is_active === false ? (
                        <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                      ) : (
                        <Eye className="h-3.5 w-3.5 text-emerald-600" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleEditItem(item)}
                      title="Edit Brand"
                      className="p-1.5 rounded-lg border border-blue-200 bg-blue-50 text-blue-700 hover:bg-blue-100 cursor-pointer"
                    >
                      <Edit3 className="h-3.5 w-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteItem(item.id)}
                      title="Remove Brand"
                      className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 text-rose-600 hover:bg-rose-100 cursor-pointer"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
