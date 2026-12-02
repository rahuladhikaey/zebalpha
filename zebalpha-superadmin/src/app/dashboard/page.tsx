"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Image from "next/image";
import Logo from "@/assets/images/official-logo.png";
import { supabase } from "@/lib/supabaseClient";
import type { Product } from "@/types/products";
import type { Category } from "@/types/categories";
import type { Order } from "@/types/orders";
import dynamic from "next/dynamic";
import React from "react";

const AdminTabSkeleton = () => (
  <div className="p-8 space-y-4 animate-pulse">
    <div className="h-8 w-64 bg-zinc-900 rounded-xl" />
    <div className="h-96 bg-zinc-950 rounded-3xl border border-zinc-800" />
  </div>
);

class TabErrorBoundary extends React.Component<
  { children: React.ReactNode; activeTab: string; onReset: () => void },
  { hasError: boolean; error: Error | null }
> {
  constructor(props: any) {
    super(props);
    this.state = { hasError: false, error: null };
  }

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: any) {
    console.error("[TabErrorBoundary caught error in tab]:", this.props.activeTab, error, errorInfo);
    if (typeof window !== "undefined") {
      try {
        localStorage.removeItem("admin_active_tab");
      } catch (_) {}
    }
  }

  componentDidUpdate(prevProps: any) {
    if (prevProps.activeTab !== this.props.activeTab && this.state.hasError) {
      this.setState({ hasError: false, error: null });
    }
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="p-8 my-6 bg-zinc-950 border border-zinc-800 rounded-3xl text-center max-w-xl mx-auto shadow-2xl">
          <div className="h-12 w-12 rounded-2xl bg-amber-500/10 border border-amber-500/30 flex items-center justify-center text-amber-400 mb-4 mx-auto text-xl font-black">
            ⚠️
          </div>
          <h3 className="text-base font-black text-white uppercase tracking-wider mb-2">
            Section Temporarily Unavailable
          </h3>
          <p className="text-xs text-zinc-400 mb-6">
            An error occurred while loading this administrative view ({this.props.activeTab}). You can return to the Dashboard Overview safely.
          </p>
          <button
            onClick={() => {
              this.setState({ hasError: false, error: null });
              this.props.onReset();
            }}
            className="px-6 py-2.5 rounded-xl bg-white hover:bg-zinc-200 text-black font-black text-xs uppercase tracking-wider transition cursor-pointer shadow-md shadow-white/10"
          >
            ← Return to Dashboard Overview
          </button>
        </div>
      );
    }
    return this.props.children;
  }
}

const DashboardOverview = dynamic(() => import("@/components/DashboardOverview"), { ssr: false, loading: () => <AdminTabSkeleton /> });

const SellerManagementView = dynamic(() => import("@/components/admin/SellerManagementView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const ProductApprovalView = dynamic(() => import("@/components/admin/ProductApprovalView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const InventoryMonitoringView = dynamic(() => import("@/components/admin/InventoryMonitoringView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const StockAlertsView = dynamic(() => import("@/components/admin/StockAlertsView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const OrderManagementView = dynamic(() => import("@/components/admin/OrderManagementView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const AsCardsLoyaltyView = dynamic(() => import("@/components/admin/AsCardsLoyaltyView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const ReferralWalletAdminView = dynamic(() => import("@/components/admin/ReferralWalletAdminView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const ShippingLogisticsView = dynamic(() => import("@/components/admin/ShippingLogisticsView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const ReportsAnalyticsView = dynamic(() => import("@/components/admin/ReportsAnalyticsView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const NotificationsBroadcastView = dynamic(() => import("@/components/admin/NotificationsBroadcastView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const SecurityAuditView = dynamic(() => import("@/components/admin/SecurityAuditView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const MarketplaceSettingsView = dynamic(() => import("@/components/admin/MarketplaceSettingsView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const SettlementDashboard = dynamic(() => import("@/components/admin/SettlementDashboard"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const RevenueDashboard = dynamic(() => import("@/components/admin/RevenueDashboard"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const ReturnsClaimsView = dynamic(() => import("@/components/admin/ReturnsClaimsView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const CuratedCollectionsView = dynamic(() => import("@/components/admin/CuratedCollectionsView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const PartnerBrandsAdminView = dynamic(() => import("@/components/admin/PartnerBrandsAdminView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const SupportDeskView = dynamic(() => import("@/components/admin/SupportDeskView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const SellerMarketingView = dynamic(() => import("@/components/admin/SellerMarketingView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const AeoGeoManagementView = dynamic(() => import("@/components/admin/AeoGeoManagementView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const CategoryManagementView = dynamic(() => import("@/components/admin/CategoryManagementView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const CustomerIntelligenceView = dynamic(() => import("@/components/admin/CustomerIntelligenceView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const RecommendationAnalyticsView = dynamic(() => import("@/components/admin/RecommendationAnalyticsView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const ZebQuickCommandCenterView = dynamic(() => import("@/components/admin/ZebQuickCommandCenterView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const CustomStudioAdminView = dynamic(() => import("@/components/admin/CustomStudioAdminView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const ExperienceManagementStudioView = dynamic(() => import("@/components/admin/ExperienceManagementStudioView"), { ssr: false, loading: () => <AdminTabSkeleton /> });
const CategoryStorefrontStudioView = dynamic(() => import("@/components/admin/CategoryStorefrontStudioView"), { ssr: false, loading: () => <AdminTabSkeleton /> });

export default function AdminPage() {
  const router = useRouter();
  const [loading, setLoading] = useState(true);
  const [isDarkMode, setIsDarkMode] = useState(() => {
    if (typeof window !== "undefined") {
      return document.documentElement.classList.contains("dark") || localStorage.getItem("theme") === "dark";
    }
    return false;
  });

  useEffect(() => {
    if (isDarkMode) {
      document.documentElement.classList.add("dark");
      localStorage.setItem("theme", "dark");
    } else {
      document.documentElement.classList.remove("dark");
      localStorage.setItem("theme", "light");
    }
  }, [isDarkMode]);

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [sellers, setSellers] = useState<any[]>([]);
  const [customers, setCustomers] = useState<any[]>([]);
  const [tab, setTabState] = useState("dashboard");

  const VALID_TABS = new Set([
    "dashboard",
    "experience-management",
    "sdui-studio",
    "custom-studio",
    "customers",
    "recommendations",
    "sellers",
    "products",
    "categories",
    "category-storefront",
    "curated-collections",
    "partner-brands",
    "referral-wallet",
    "editorial-cards",
    "inventory",
    "alerts",
    "orders",
    "returns-claims",
    "support",
    "as-card",
    "shipping",
    "reports",
    "notifications",
    "security",
    "aeo-geo",
    "settings",
    "settlements",
    "revenue",
    "seller-marketing",
  ]);

  // Restore active tab from localStorage on mount
  useEffect(() => {
    if (typeof window !== "undefined") {
      try {
        const savedTab = localStorage.getItem("admin_active_tab");
        if (savedTab === "platform-fee-config") {
          setTabState("settings");
        } else if (savedTab && VALID_TABS.has(savedTab)) {
          setTabState(savedTab);
        } else {
          setTabState("dashboard");
          localStorage.removeItem("admin_active_tab");
        }
      } catch (_) {
        setTabState("dashboard");
      }
    }
  }, []);

  const setTab = (newTab: string) => {
    setTabState(newTab);
    if (typeof window !== "undefined") {
      localStorage.setItem("admin_active_tab", newTab);
    }
    if (newTab === "products" || newTab === "sellers" || newTab === "dashboard" || newTab === "inventory") {
      fetchData(false);
    }
  };

  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isHovered, setIsHovered] = useState(false);
  const isExpanded = isHovered || isSidebarOpen;

  const [statusMessage, setStatusMessage] = useState("");
  const [adminUser, setAdminUser] = useState("Super Admin");

  const fetchData = async (isInitial: boolean = false) => {
    // Only show full-page loading skeleton on initial mount, NEVER on background refetches
    if (isInitial) {
      setLoading(true);
    }
    try {
      let sellersData: any[] = [];
      try {
        const sFetch = await fetch("/api/admin/sellers");
        const sJson = await sFetch.json();
        if (sJson.success && Array.isArray(sJson.data)) {
          sellersData = sJson.data;
        }
      } catch (_) {}

      let productsData: any[] = [];
      try {
        const pFetch = await fetch("/api/admin/products");
        const pJson = await pFetch.json();
        if (pJson.success && Array.isArray(pJson.data)) {
          productsData = pJson.data;
        }
      } catch (_) {}

      if (productsData.length === 0) {
        const SLIM_DASHBOARD_PRODUCT_FIELDS = "id, name, brand, price, mrp, stock, low_stock_limit, status, tier, collection, is_active, is_approved, approval_status, category_id, seller_id, created_at, image_url";
        const { data: directProds, error: directErr } = await supabase.from("products").select(SLIM_DASHBOARD_PRODUCT_FIELDS).order("created_at", { ascending: false });
        if (!directErr && directProds && directProds.length > 0) {
          productsData = directProds;
        } else {
          const { data: allProds } = await supabase.from("products").select("*").order("created_at", { ascending: false });
          if (allProds) productsData = allProds;
        }
      }

      // Ensure thumbnail_url is normalized for all components
      if (Array.isArray(productsData)) {
        productsData = productsData.map((p: any) => ({
          ...p,
          thumbnail_url: p.thumbnail_url || p.image_url || (Array.isArray(p.images) && p.images[0]) || ""
        }));
      }

      const [cRes, oRes, custRes] = await Promise.all([
        supabase.from("categories").select("*").order("name"),
        fetch("/api/admin/orders").then(r => r.json()).catch(() => ({ data: [] })),
        supabase.from("profiles").select("*").order("created_at", { ascending: false })
      ]);

      let loadedOrders = oRes.data || [];
      if (loadedOrders.length === 0) {
        const { data: directOrders } = await supabase.from("orders").select("*").order("created_at", { ascending: false });
        loadedOrders = directOrders || [];
      }

      const deduplicatedOrders = loadedOrders.filter((ord: any) => {
        const num = String(ord.order_number || ord.id || "").trim();
        if (!/-S\d+$/i.test(num) && !/-SO\d+$/i.test(num)) {
          const hasSubOrder = loadedOrders.some((other: any) => {
            const otherNum = String(other.order_number || other.id || "").trim();
            return (otherNum.startsWith(num + "-S") || otherNum.startsWith(num + "-SO")) && otherNum !== num;
          });
          if (hasSubOrder) return false;
        }
        return true;
      });

      setOrders(deduplicatedOrders);
      setProducts(productsData || []);
      setCategories(cRes.data || []);
      setSellers(sellersData);
      setCustomers(custRes.data || []);
    } catch (e) {
      console.warn("Notice loading dashboard overview data:", e);
    } finally {
      if (isInitial) {
        setLoading(false);
      }
    }
  };

  useEffect(() => {
    fetchData(true);
  }, []);

  // Keyboard listener for Escape key to close mobile drawer
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape" && isSidebarOpen) {
        setIsSidebarOpen(false);
      }
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [isSidebarOpen]);

  const handleLogout = async () => {
    try {
      await fetch("/api/admin/logout", {
        method: "POST",
        credentials: "include",
      });
    } catch (err) {
      console.warn("Logout request failed:", err);
    }
    try {
      await supabase.auth.signOut();
    } catch (_) {}
    if (typeof window !== "undefined") {
      localStorage.removeItem("zebalpha_admin_saved_key1");
      localStorage.removeItem("zebalpha_admin_saved_key2");
      localStorage.removeItem("zebalpha_access_token");
      localStorage.removeItem("admin_token");
      localStorage.removeItem("admin_active_tab");
      window.location.href = "/";
    }
  };

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-zinc-50 dark:bg-slate-950">
        <p className="text-slate-600 dark:text-slate-400 font-bold text-xs">Loading Super Admin Platform...</p>
      </main>
    );
  }

  const MENU_ITEMS = [
    { id: 'dashboard', label: 'Overview & Analytics', icon: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v2a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM16 13a1 1 0 011-1h2a1 1 0 011 1v6a1 1 0 01-1 1h-2a1 1 0 01-1-1v-6z' },
    { id: 'zeb-quick', label: 'ZebQuick Quick Commerce', badge: '5-6 HR', icon: 'M13 10V3L4 14h7v7l9-11h-7z' },
    { id: 'experience-management', label: 'Experience Management', badge: 'DEMS', icon: 'M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01' },
    { id: 'customers', label: 'Customer Intelligence', badge: 'LIVE', icon: 'M12 4.354a4 4 0 110 5.292M15 21H3v-1a6 6 0 0112 0v1zm0 0h6v-1a6 6 0 00-9-5.197M13 7a4 4 0 11-8 0 4 4 0 018 0z' },
    { id: 'recommendations', label: 'Recommendation Engine', badge: 'AI', icon: 'M9.663 17h4.673M12 3v1m6.364 1.636l-.707.707M21 12h-1M4 12H3m3.343-5.657l-.707-.707m2.828 9.9a5 5 0 117.072 0l-.548.547A3.374 3.374 0 0014 18.469V19a2 2 0 11-4 0v-.531c0-.895-.356-1.754-.988-2.386l-.548-.547z' },
    { id: 'sellers', label: 'Seller Management', icon: 'M17 20h5v-2a3 3 0 00-5.356-1.857M17 20H7m10 0v-2c0-.656-.126-1.283-.356-1.857M7 20H2v-2a3 3 0 015.356-1.857M7 20v-2c0-.656.126-1.283.356-1.857m0 0a5.002 5.002 0 019.288 0M15 7a3 3 0 11-6 0 3 3 0 016 0zm6 3a2 2 0 11-4 0 2 2 0 014 0zM7 10a2 2 0 11-4 0 2 2 0 014 0z' },
    { id: 'products', label: 'Product Approvals', icon: 'M5 8h14M5 8a2 2 0 110-4h14a2 2 0 110 4M5 8v10a2 2 0 002 2h10a2 2 0 002-2V8m-9 4h4' },
    { id: 'categories', label: 'Categories & Taxonomy', badge: 'DYNAMIC', icon: 'M4 6h16M4 10h16M4 14h16M4 18h16' },
    { id: 'category-storefront', label: 'Category Storefront Studio', badge: 'SDUI', icon: 'M4 5a1 1 0 011-1h14a1 1 0 011 1v4a1 1 0 01-1 1H5a1 1 0 01-1-1V5zM4 13a1 1 0 011-1h6a1 1 0 011 1v6a1 1 0 01-1 1H5a1 1 0 01-1-1v-6zM14 13a1 1 0 011-1h4a1 1 0 011 1v6a1 1 0 01-1 1h-4a1 1 0 01-1-1v-6z' },
    { id: 'curated-collections', label: 'Curated Collections', badge: 'HOMEPAGE', icon: 'M4 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2V6zM14 6a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2V6zM4 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2H6a2 2 0 01-2-2v-2zM14 16a2 2 0 012-2h2a2 2 0 012 2v2a2 2 0 01-2 2h-2a2 2 0 01-2-2v-2z' },
    { id: 'partner-brands', label: 'Official Partner Brands', badge: 'ICONS', icon: 'M9 12l2 2 4-4M7.835 4.697a3.42 3.42 0 001.946-.806 3.42 3.42 0 014.438 0 3.42 3.42 0 001.946.806 3.42 3.42 0 013.138 3.138 3.42 3.42 0 00.806 1.946 3.42 3.42 0 010 4.438 3.42 3.42 0 00-.806 1.946 3.42 3.42 0 01-3.138 3.138 3.42 3.42 0 00-1.946.806 3.42 3.42 0 01-4.438 0 3.42 3.42 0 00-1.946-.806 3.42 3.42 0 01-3.138-3.138 3.42 3.42 0 00-.806-1.946 3.42 3.42 0 010-4.438 3.42 3.42 0 00.806-1.946 3.42 3.42 0 013.138-3.138z' },
    { id: 'custom-studio', label: 'Custom Studio & Showcase', badge: 'CDN SYNC', icon: 'M7 21a4 4 0 01-4-4V5a2 2 0 012-2h4a2 2 0 012 2v12a4 4 0 01-4 4zm0 0h12a2 2 0 002-2v-4a2 2 0 00-2-2h-2.343M11 7.343l1.657-1.657a2 2 0 012.828 0l2.829 2.829a2 2 0 010 2.828l-8.486 8.485M7 17h.01' },
    { id: 'inventory', label: 'Inventory Monitoring', icon: 'M20 7l-8-4-8 4m16 0l-8 4m8-4v10l-8 4m0-10L4 7m8 4v10M4 7v10l8 4' },
    { id: 'alerts', label: 'Stock Alerts & Notify', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9' },
    { id: 'orders', label: 'Orders ∨', icon: 'M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 100 4 2 2 0 000-4z' },
    { id: 'support', label: 'Support Desk', icon: 'M8 10h.01M12 10h.01M16 10h.01M9 16H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-5l-5 5v-5z' },
    { id: 'returns-claims', label: 'Returns', icon: 'M4 4v5h.582m15.356 2A8.001 8.001 0 004.582 9m0 0H9m11 11v-5h-.581m0 0a8.003 8.003 0 01-15.357-2m15.357 2H15' },
    { id: 'as-card', label: 'Alpha Cards & Loyalty', icon: 'M3 10h18M7 15h1m4 0h1m-7 4h12a3 3 0 003-3V8a3 3 0 00-3-3H6a3 3 0 00-3 3v8a3 3 0 003 3z' },
    { id: 'referral-wallet', label: 'Referral & Wallet Engine', badge: 'GROWTH', icon: 'M12 8v13m0-13V6a2 2 0 112 2h-2zm0 0V5.5A2.5 2.5 0 109.5 8H12zm-7 4h14M5 12a2 2 0 110-4h14a2 2 0 110 4M5 12v7a2 2 0 002 2h10a2 2 0 002-2v-7' },
    { id: 'shipping', label: 'Shipping & Logistics', icon: 'M9 17a2 2 0 11-4 0 2 2 0 014 0zM19 17a2 2 0 11-4 0 2 2 0 014 0zM13 16V6a1 1 0 00-1-1H4a1 1 0 00-1 1v10a1 1 0 001 1h1m8-1a1 1 0 01-1 1H9m4-1V8a1 1 0 011-1h2.586a1 1 0 01.707.293l3.414 3.414a1 1 0 01.293.707V16a1 1 0 01-1 1h-1m-6-1a1 1 0 001 1h1' },
    { id: 'settlements', label: 'Route Settlements', badge: 'AUTOMATED', icon: 'M12 8c-1.657 0-3 .895-3 2s1.343 2 3 2 3 .895 3 2-1.343 2-3 2m0-8c1.11 0 2.08.402 2.599 1M12 8V7m0 1v8m0 0v1m0-1c-1.11 0-2.08-.402-2.599-1M21 12a9 9 0 11-18 0 9 9 0 0118 0z' },
    { id: 'revenue', label: 'Revenue & Analytics', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
    { id: 'aeo-geo', label: 'AEO / GEO Engine', badge: 'AI-SEO', icon: 'M13 10V3L4 14h7v7l9-11h-7z' },
    { id: 'settings', label: 'Marketplace Settings', icon: 'M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z' },
    { id: 'reports', label: 'Reports & Analytics', icon: 'M9 19v-6a2 2 0 00-2-2H5a2 2 0 00-2 2v6a2 2 0 002 2h2a2 2 0 002-2zm0 0V9a2 2 0 012-2h2a2 2 0 012 2v10m-6 0a2 2 0 002 2h2a2 2 0 002-2m0 0V5a2 2 0 012-2h2a2 2 0 012 2v14a2 2 0 01-2 2h-2a2 2 0 01-2-2z' },
    { id: 'seller-marketing', label: 'Seller Marketing & Branding', badge: 'NEW', icon: 'M11 5.882V19.24a1.76 1.76 0 01-3.417.592l-2.147-6.15M18 13a3 3 0 100-6M5.436 13.683A4.001 4.001 0 017 6h1.832c4.1 0 7.625-1.234 9.168-3v14c-1.543-1.766-5.067-3-9.168-3H7a3.988 3.988 0 01-1.564-.317z' },
    { id: 'notifications', label: 'Notifications', icon: 'M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9' },
    { id: 'security', label: 'Security & Audit', icon: 'M9 12l2 2 4-4m5.618-4.016A11.955 11.955 0 0112 2.944a11.955 11.955 0 01-8.618 3.04A12.02 12.02 0 003 9c0 5.591 3.824 10.29 9 11.622 5.176-1.332 9-6.03 9-11.622 0-1.042-.133-2.052-.382-3.016z' }
  ];

  return (
    <div className="flex h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-white overflow-hidden font-sans relative">
      {/* Mobile Drawer Overlay */}
      {isSidebarOpen && (
        <div
          className="fixed inset-0 bg-slate-900/50 backdrop-blur-sm z-40 lg:hidden transition-opacity"
          onClick={() => setIsSidebarOpen(false)}
          aria-hidden="true"
        />
      )}

      {/* Hover-to-Expand Sidebar */}
      <aside 
        role="navigation"
        aria-label="Super Admin Main Navigation"
        onMouseEnter={() => setIsHovered(true)}
        onMouseLeave={() => setIsHovered(false)}
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-black border-r border-zinc-800/80 backdrop-blur-2xl transition-all duration-300 ease-in-out ${
          isSidebarOpen ? 'translate-x-0 w-72' : '-translate-x-full lg:translate-x-0'
        } ${isExpanded ? 'w-72 shadow-2xl shadow-black/80' : 'w-20'}`}
      >
        {/* Brand Logo Header */}
        <div className={`flex h-20 items-center border-b border-zinc-800 shrink-0 transition-all duration-300 ${
          isExpanded ? "justify-between px-5" : "justify-center px-0"
        }`}>
          <div className={`flex items-center min-w-0 ${isExpanded ? "gap-3.5" : "justify-center"}`}>
            <div className="w-10 h-10 min-w-10 min-h-10 rounded-full flex items-center justify-center overflow-hidden shrink-0 border border-zinc-700 shadow-md bg-zinc-900">
              <Image
                src={Logo}
                alt="ZEB-ALPHA Super Admin Logo"
                className="w-full h-full object-cover rounded-full"
                width={40}
                height={40}
              />
            </div>
            <div className={`min-w-0 transition-all duration-300 ${isExpanded ? "opacity-100 w-auto" : "opacity-0 w-0 overflow-hidden hidden"}`}>
              <h1 className="text-sm font-black tracking-tight text-white uppercase truncate whitespace-nowrap">Super Admin</h1>
              <p className="text-[10px] font-bold text-zinc-400 uppercase tracking-widest truncate whitespace-nowrap">{adminUser}</p>
            </div>
          </div>

          {isSidebarOpen && (
            <button 
              onClick={() => setIsSidebarOpen(false)} 
              className="lg:hidden text-zinc-400 hover:text-white p-1 rounded-lg hover:bg-zinc-800"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M6 18L18 6M6 6l12 12" /></svg>
            </button>
          )}
        </div>

        {/* Navigation Items */}
        <nav
          className={`flex-1 overflow-y-auto overflow-x-hidden py-5 space-y-1.5 no-scrollbar ${
            isExpanded ? "px-3" : "px-2"
          }`}
        >
          {MENU_ITEMS.map((t: any) => (
            <div key={t.id} className="relative group/item flex justify-center">
              <button
                onClick={() => { setTab(t.id); setIsSidebarOpen(false); }}
                title={!isExpanded ? t.label : undefined}
                className={`flex items-center rounded-2xl text-xs font-bold transition-all cursor-pointer ${
                  isExpanded
                    ? "w-full justify-between gap-2 px-3.5 py-3"
                    : "h-11 w-11 justify-center p-0"
                } ${
                  tab === t.id
                    ? 'bg-white text-black shadow-lg shadow-white/10 font-extrabold'
                    : 'text-zinc-400 hover:bg-white/10 hover:text-white'
                }`}
              >
                {isExpanded ? (
                  <>
                    <div className="flex items-center gap-3 min-w-0 flex-1">
                      <svg
                        className={`h-5 w-5 shrink-0 ${tab === t.id ? 'text-black' : 'text-zinc-400'}`}
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth={2}
                      >
                        <path strokeLinecap="round" strokeLinejoin="round" d={t.icon} />
                      </svg>
                      <span className="truncate">{t.label}</span>
                    </div>

                    {t.badge && (
                      <span
                        className={`text-[9px] font-black uppercase px-2 py-0.5 rounded-full border shrink-0 ${
                          tab === t.id
                            ? 'bg-black/10 text-black border-black/20'
                            : 'bg-amber-500/10 text-amber-400 border-amber-500/20'
                        }`}
                      >
                        {t.badge}
                      </span>
                    )}
                  </>
                ) : (
                  <svg
                    className={`h-5 w-5 shrink-0 ${tab === t.id ? 'text-black' : 'text-zinc-300'}`}
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth={2}
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d={t.icon} />
                  </svg>
                )}
              </button>

              {/* Flyout Label Tooltip on Hover in Slim Collapsed Mode */}
              {!isExpanded && (
                <div className="fixed left-20 ml-2 hidden lg:group-hover/item:flex items-center gap-2 z-50 bg-zinc-900 border border-zinc-700 text-white font-black text-xs px-3.5 py-2 rounded-xl shadow-2xl backdrop-blur-md animate-in fade-in slide-in-from-left-2 pointer-events-none">
                  <span>{t.label}</span>
                  {t.badge && (
                    <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-amber-500/20 text-amber-300 border border-amber-500/30">
                      {t.badge}
                    </span>
                  )}
                </div>
              )}
            </div>
          ))}
        </nav>

        {/* User Card & Logout */}
        <div className="p-3 border-t border-zinc-800 shrink-0 bg-zinc-950/60 flex justify-center">
          <button
            onClick={handleLogout}
            className={`flex items-center rounded-2xl text-xs font-bold text-rose-500 hover:bg-rose-950/40 transition-colors cursor-pointer ${
              isExpanded ? "w-full gap-3 px-3.5 py-3" : "h-11 w-11 justify-center p-0"
            }`}
            title="Sign Out"
          >
            <svg className="h-5 w-5 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M17 16l4-4m0 0l-4-4m4 4H7" />
            </svg>
            {isExpanded && <span className="whitespace-nowrap">Sign Out</span>}
          </button>
        </div>
      </aside>

      {/* Main Content */}
      <main className="flex-1 flex flex-col h-screen overflow-hidden bg-[#050505] text-white transition-colors duration-200 relative lg:pl-20">
        {/* Top Header */}
        <header className="h-20 bg-zinc-950/80 backdrop-blur-md border-b border-zinc-800 flex items-center justify-between px-4 sm:px-8 shrink-0 z-30 transition-colors duration-200">
          <div className="flex items-center gap-4">
            <button
              onClick={() => setIsSidebarOpen(true)}
              className="lg:hidden p-2 -ml-2 text-zinc-400 hover:bg-zinc-800 rounded-xl transition-colors"
            >
              <svg className="w-6 h-6" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M4 6h16M4 12h16M4 18h16" /></svg>
            </button>
            <div className="hidden sm:flex items-center bg-zinc-900 border border-zinc-800 rounded-full px-4 py-2 w-64 focus-within:border-white transition-all">
              <svg className="w-4 h-4 text-zinc-400 shrink-0" fill="none" viewBox="0 0 24 24" stroke="currentColor"><path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" /></svg>
              <input type="text" placeholder="Search everywhere..." className="bg-transparent border-none outline-none w-full text-xs font-medium pl-3 text-white placeholder:text-zinc-500" />
            </div>
          </div>
          <div className="flex items-center gap-4">
            <div className="h-9 w-9 rounded-full bg-white text-black font-black text-xs flex items-center justify-center shadow-md cursor-pointer border border-white/20">
              <span>SA</span>
            </div>
          </div>
        </header>

        {/* Scrollable Content Area */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-8">
          <div className="max-w-[1400px] mx-auto w-full space-y-6">
            {statusMessage && (
              <div className="mb-8 flex items-center gap-4 rounded-2xl bg-amber-50 p-4 border border-amber-100 shadow-sm animate-in fade-in">
                <div className="h-8 w-8 rounded-full bg-amber-100 flex items-center justify-center shrink-0">
                  <svg className="h-4 w-4 text-amber-600" fill="none" viewBox="0 0 24 24" stroke="currentColor">
                    <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M13 16h-1v-4h-1m1-4h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
                  </svg>
                </div>
                <p className="text-xs font-bold text-amber-900">{statusMessage}</p>
              </div>
            )}

            <TabErrorBoundary activeTab={tab} onReset={() => setTab("dashboard")}>
              {tab === "dashboard" && (
                <DashboardOverview
                  orders={orders}
                  products={products}
                  customers={customers}
                  categories={categories}
                  loading={loading}
                  onRefresh={fetchData}
                />
              )}

              {tab === "zeb-quick" && <ZebQuickCommandCenterView />}

              {(tab === "experience-management" || tab === "sdui-studio") && (
                <ExperienceManagementStudioView onNavigateTab={setTab} />
              )}

              {tab === "customers" && (
                <CustomerIntelligenceView />
              )}

              {tab === "recommendations" && (
                <RecommendationAnalyticsView />
              )}

              {tab === "sellers" && (
                <SellerManagementView
                  initialSellers={sellers}
                  initialProducts={products}
                  initialOrders={orders}
                  onRefresh={fetchData}
                />
              )}
              {tab === "products" && (
                <ProductApprovalView
                  initialProducts={products}
                  initialSellers={sellers}
                  onRefresh={fetchData}
                />
              )}
              {tab === "categories" && <CategoryManagementView onRefresh={fetchData} />}
              {tab === "category-storefront" && <CategoryStorefrontStudioView />}
              {tab === "curated-collections" && <CuratedCollectionsView />}
              {tab === "partner-brands" && <PartnerBrandsAdminView />}
              {(tab === "custom-studio" || tab === "editorial-cards") && <CustomStudioAdminView />}
              {tab === "inventory" && (
                <InventoryMonitoringView
                  initialProducts={products}
                  onRefresh={fetchData}
                />
              )}
              {tab === "alerts" && (
                <StockAlertsView
                  initialProducts={products}
                  onRefresh={fetchData}
                />
              )}
              {tab === "orders" && (
                <OrderManagementView
                  initialOrders={orders}
                  initialSellers={sellers}
                  initialProducts={products}
                  onRefresh={fetchData}
                />
              )}
              {tab === "returns-claims" && <ReturnsClaimsView />}
              {tab === "support" && <SupportDeskView />}
              {tab === "as-card" && <AsCardsLoyaltyView />}
              {tab === "referral-wallet" && <ReferralWalletAdminView />}
              {tab === "shipping" && <ShippingLogisticsView />}
              {tab === "reports" && <ReportsAnalyticsView orders={orders} products={products} sellers={sellers} />}
              {tab === "seller-marketing" && <SellerMarketingView />}
              {tab === "notifications" && <NotificationsBroadcastView />}
              {tab === "security" && <SecurityAuditView />}
              {tab === "aeo-geo" && <AeoGeoManagementView products={products} categories={categories} onRefresh={fetchData} />}
              {tab === "settings" && <MarketplaceSettingsView />}
              {tab === "settlements" && <SettlementDashboard />}
              {tab === "revenue" && <RevenueDashboard />}
            </TabErrorBoundary>
          </div>
        </div>
      </main>
    </div>
  );
}
