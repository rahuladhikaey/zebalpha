"use client";

import { useCart } from "@/context/CartContext";
import { useAuth } from "@/context/AuthContext";
import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabaseClient";
import Link from "next/link";
import { ArrowLeft, Trash2, Zap, Minus, Plus, Tag, Check, X, Truck, Gift, CheckCircle2 } from "lucide-react";
import { DeliveryEstimateWidget } from "@/components/DeliveryEstimateWidget";
import { useIsNativeApp, useOfficialTheme } from "@/lib/platform";
import { IMAGE_VARIANTS } from "@/services/imageOptimizationService";
import { useFirstOrderOffer } from "@/hooks/useFirstOrderOffer";
import { resolveOrderDiscounts } from "@/lib/firstOrderOffer";
import {
  DEFAULT_REFERRAL_WALLET_CONFIG,
  ReferralWalletConfig,
  computeWalletAndCoinRedemptionMath,
} from "@/lib/referralWalletTypes";
import { getStoredFriendReferralCode } from "@/components/marketing/FriendReferralTracker";
import { WalletAndCoinsCheckoutPanel } from "@/components/checkout/WalletAndCoinsCheckoutPanel";

export default function CartPage() {
  const router = useRouter();
  const { user } = useAuth();
  const isNativeApp = useIsNativeApp();
  const isOfficialTheme = useOfficialTheme();
  const { cart, updateQuantity, removeFromCart, clearCart, totalValue, addToCart } = useCart();
  const {
    config: firstOrderConfig,
    eligible: isFirstOrderEligible,
    loading: firstOrderLoading,
  } = useFirstOrderOffer();
  
  const [crossSellProducts, setCrossSellProducts] = useState<any[]>([]);
  const [billingSettings, setBillingSettings] = useState({
    deliveryFee: 0,
    freeDeliveryThreshold: 0,
    packagingFee: 0,
    tax: 0
  });
  const [cartOffer, setCartOffer] = useState<{ threshold: number; percentage: number; isActive: boolean } | null>(null);

  // Promotional & Friend Referral Coupon State
  const [couponInput, setCouponInput] = useState("");
  const [appliedCoupon, setAppliedCoupon] = useState<any>(null);
  const [couponDiscount, setCouponDiscount] = useState(0);
  const [couponError, setCouponError] = useState("");
  const [couponSuccess, setCouponSuccess] = useState("");
  const [availableCoupons, setAvailableCoupons] = useState<any[]>([]);
  const [isValidatingCoupon, setIsValidatingCoupon] = useState(false);
  const [preferManualCoupon, setPreferManualCoupon] = useState(false);

  // ZebAlpha Wallet Cash & Alpha Coins State
  const [walletConfig, setWalletConfig] = useState<ReferralWalletConfig>(DEFAULT_REFERRAL_WALLET_CONFIG);
  const [walletCashAvail, setWalletCashAvail] = useState(0);
  const [alphaCoinsAvail, setAlphaCoinsAvail] = useState(0);
  const [useWalletCash, setUseWalletCash] = useState(false);
  const [useAlphaCoins, setUseAlphaCoins] = useState(false);
  
  useEffect(() => {
    const fetchSettings = async () => {
      try {
        const { data: bData } = await supabase
          .from('store_settings')
          .select('key, value')
          .in('key', ['billing', 'marketplace_rules']);

        const map: Record<string, any> = {};
        (bData || []).forEach((row: any) => { map[row.key] = row.value; });
        const b = map.billing || {};
        const m = map.marketplace_rules || {};

        const parseNum = (val: any, fallback = 0) => {
          if (val !== undefined && val !== null && val !== "" && !isNaN(Number(val))) {
            return Number(val);
          }
          return fallback;
        };

        const delivery = parseNum(m.deliveryCharge ?? b.deliveryFee, 0);
        const freeThresh = parseNum(m.freeShippingThreshold ?? b.freeDeliveryThreshold, 0);
        const appFee = parseNum(m.appCharge ?? b.packagingFee, 0);
        const tax = parseNum(b.tax, 0);

        setBillingSettings({
          deliveryFee: delivery,
          freeDeliveryThreshold: freeThresh,
          packagingFee: appFee,
          tax: tax
        });
      } catch (_) {}
    };
    fetchSettings();

    const fetchOffer = async () => {
      try {
        const { data } = await supabase.from('store_settings').select('value').eq('key', 'global_cart_offer').maybeSingle();
        if (data && data.value && data.value.isActive === true && Number(data.value.threshold) > 0 && Number(data.value.percentage) > 0) {
          setCartOffer({
            threshold: Number(data.value.threshold),
            percentage: Number(data.value.percentage),
            isActive: true
          });
        } else {
          setCartOffer(null);
        }
      } catch (_) {
        setCartOffer(null);
      }
    };
    fetchOffer();

    const fetchCoupons = async () => {
      try {
        const { data } = await supabase
          .from('store_settings')
          .select('value')
          .eq('key', 'promotional_coupons')
          .maybeSingle();

        const couponList = Array.isArray(data?.value) ? data.value.filter((c: any) => c.active !== false) : [];
        setAvailableCoupons(couponList);

        if (typeof window !== "undefined") {
          const cached = sessionStorage.getItem("applied_coupon") || getStoredFriendReferralCode();
          if (cached) {
            setCouponInput(cached.toUpperCase());
          }
        }
      } catch (err) {
        console.warn("Notice loading coupons in cart:", err);
      }
    };
    fetchCoupons();

    // Load user's live Wallet Cash & Alpha Coins balance
    const fetchWallet = async () => {
      try {
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        if (!token) return;
        const res = await fetch("/api/referral/wallet", {
          headers: { Authorization: `Bearer ${token}` },
          cache: "no-store",
        });
        const json = await res.json();
        if (res.ok && json.success && json.data) {
          setWalletCashAvail(Number(json.data.availableCash || 0));
          setAlphaCoinsAvail(Number(json.data.availableCoins || 0));
          if (json.data.config) setWalletConfig(json.data.config);
        }
      } catch {}
    };
    fetchWallet();

    const fetchCrossSells = async () => {
      const { data } = await supabase
        .from('products')
        .select('id, name, price, mrp, image_url, images, is_active, stock')
        .eq('is_active', true)
        .limit(6);
      if (data) {
        const inCartIds = new Set(cart.map(c => c.id));
        const mapped = data.map((p: any) => ({
          ...p,
          thumbnail_url: p.image_url || (Array.isArray(p.images) && p.images[0]) || '',
        }));
        setCrossSellProducts(mapped.filter(p => !inCartIds.has(p.id)));
      }
    };
    if (cart.length > 0) fetchCrossSells();
  }, [cart]);

  const applyCouponCode = async (codeToApply?: string, couponList = availableCoupons) => {
    const rawCode = (codeToApply || couponInput).trim().toUpperCase();
    setCouponError("");
    setCouponSuccess("");

    if (!rawCode) {
      setCouponError("Please enter a coupon code.");
      return;
    }

    setIsValidatingCoupon(true);

    try {
      let matched = couponList.find(
        (c) => c.code && String(c.code).trim().toUpperCase() === rawCode && c.active !== false
      );

      if (!matched) {
        // Check Customer Friend Referral Coupon via server API (8-day validity, max 5 accounts, self-use blocked, min ₹449)
        const { data: sessionData } = await supabase.auth.getSession();
        const token = sessionData?.session?.access_token;
        const refRes = await fetch("/api/referral/validate", {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
          },
          body: JSON.stringify({
            code: rawCode,
            subtotal: totalValue,
            userId: user?.id || null,
            userEmail: user?.email || null,
          }),
        });
        const refJson = await refRes.json().catch(() => null);
        if (refJson?.config) setWalletConfig(refJson.config);

        if (refJson?.coupon?.isReferralCoupon) {
          if (!refJson.coupon.valid) {
            setCouponError(refJson.coupon.reason || `Friend coupon "${rawCode}" cannot be applied.`);
            setAppliedCoupon(null);
            setCouponDiscount(0);
            setIsValidatingCoupon(false);
            return;
          }

          const refDisc = Number(refJson.coupon.discountAmount || 50);
          setAppliedCoupon({
            code: rawCode,
            discount: `₹${refDisc} OFF`,
            type: "Flat",
            isReferralCoupon: true,
            minOrderAmount: refJson.config?.min_order_value || 449,
            creatorName: refJson.coupon.creatorName || null,
          });
          setCouponDiscount(refDisc);
          setPreferManualCoupon(true);
          setUseWalletCash(false); // Strictly cannot stack Wallet Cash with Friend Coupon
          setCouponSuccess(
            `🤝 Friend Coupon "${rawCode}" applied! Flat ₹${refDisc} OFF (Alpha Coins can still be stacked!).`
          );
          setCouponInput(rawCode);
          if (typeof window !== "undefined") {
            sessionStorage.setItem("applied_coupon", rawCode);
          }
          setIsValidatingCoupon(false);
          return;
        }

        setCouponError(`Coupon code "${rawCode}" is invalid or inactive.`);
        setAppliedCoupon(null);
        setCouponDiscount(0);
        setIsValidatingCoupon(false);
        return;
      }

      const minAmount = Number(matched.minOrderAmount) || 0;
      if (minAmount > 0 && totalValue < minAmount) {
        setCouponError(`Min order amount of ₹${minAmount} required to use "${rawCode}".`);
        setAppliedCoupon(null);
        setCouponDiscount(0);
        setIsValidatingCoupon(false);
        return;
      }

      if (matched.expiry) {
        const expiryDate = new Date(matched.expiry);
        expiryDate.setHours(23, 59, 59, 999);
        if (expiryDate < new Date()) {
          setCouponError(`Coupon code "${rawCode}" has expired.`);
          setAppliedCoupon(null);
          setCouponDiscount(0);
          setIsValidatingCoupon(false);
          return;
        }
      }

      let calculatedDiscount = 0;
      const discountStr = String(matched.discount || "");

      if (matched.type === "Percentage" || discountStr.includes("%")) {
        const pct = parseFloat(discountStr.replace(/[^0-9.]/g, "")) || 0;
        calculatedDiscount = Math.round(totalValue * (pct / 100));
      } else if (matched.type === "Flat Shipping Off") {
        calculatedDiscount = billingSettings.deliveryFee || 0;
      } else {
        const flatVal = parseFloat(discountStr.replace(/[^0-9.]/g, "")) || 0;
        calculatedDiscount = Math.min(totalValue, flatVal);
      }

      setAppliedCoupon(matched);
      setCouponDiscount(calculatedDiscount);
      setCouponSuccess(`🎉 Coupon "${rawCode}" applied! Saved ₹${calculatedDiscount}.`);
      setCouponInput(rawCode);
      if (typeof window !== "undefined") {
        sessionStorage.setItem("applied_coupon", rawCode);
      }
    } catch (err: any) {
      setCouponError(err.message || "Failed to validate coupon.");
    } finally {
      setIsValidatingCoupon(false);
    }
  };

  const handleRemoveCoupon = () => {
    setAppliedCoupon(null);
    setCouponDiscount(0);
    setPreferManualCoupon(false);
    setCouponInput("");
    setCouponError("");
    setCouponSuccess("");
    if (typeof window !== "undefined") {
      sessionStorage.removeItem("applied_coupon");
    }
  };

  useEffect(() => {
    if (appliedCoupon) {
      const minAmt = Number(appliedCoupon.minOrderAmount || (appliedCoupon.isReferralCoupon ? walletConfig.min_order_value : 0));
      if (minAmt > 0 && totalValue < minAmt) {
        setCouponDiscount(0);
        setCouponError(`Add ₹${Math.ceil(minAmt - totalValue)} more (min ₹${minAmt}) to keep "${appliedCoupon.code}" active.`);
        return;
      }
      setCouponError("");
      const discountStr = String(appliedCoupon.discount || "");
      if (appliedCoupon.type === "Percentage" || discountStr.includes("%")) {
        const pct = parseFloat(discountStr.replace(/[^0-9.]/g, "")) || 0;
        setCouponDiscount(Math.round(totalValue * (pct / 100)));
      } else if (appliedCoupon.type === "Flat Shipping Off") {
        setCouponDiscount(billingSettings.deliveryFee || 0);
      } else {
        const flatVal = parseFloat(discountStr.replace(/[^0-9.]/g, "")) || 0;
        setCouponDiscount(Math.min(totalValue, flatVal));
      }
    }
  }, [totalValue, appliedCoupon, billingSettings.deliveryFee, walletConfig.min_order_value]);

  if (cart.length === 0) {
    return (
      <main className={`min-h-screen bg-black text-white flex flex-col items-center justify-center p-4 ${isNativeApp ? "pb-24" : ""}`}>
        <div className="h-24 w-24 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center mb-4 text-white">
          <span className="text-4xl">🛒</span>
        </div>
        <h2 className="text-xl font-black text-white mb-2">Your cart is empty</h2>
        <p className="text-sm font-bold text-zinc-400 mb-6 text-center">Add some limited drops to start your collection!</p>
        <button 
          onClick={() => router.push('/')}
          data-photo-overlay={isOfficialTheme ? "true" : undefined}
          className={`${isOfficialTheme ? "bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] text-white border border-[#1A63F5]/60 shadow-[0_6px_18px_rgba(26,99,245,0.28)]" : "bg-white text-black hover:bg-zinc-200 shadow-white/10"} px-8 py-3.5 rounded-2xl font-black text-sm uppercase tracking-widest transition-colors shadow-lg cursor-pointer`}
        >
          Browse Collection
        </button>
      </main>
    );
  }

  const offerApplied = Boolean(cartOffer && cartOffer.isActive && cartOffer.threshold > 0 && totalValue >= cartOffer.threshold && cartOffer.percentage > 0);
  const discountAmount = offerApplied && cartOffer ? Math.round(totalValue * cartOffer.percentage / 100) : 0;

  const discountResolution = resolveOrderDiscounts({
    subtotal: totalValue,
    firstOrderEligible: !firstOrderLoading && isFirstOrderEligible,
    firstOrderConfig,
    cartOfferDiscount: discountAmount,
    manualCouponDiscount: appliedCoupon ? couponDiscount : 0,
    manualCouponCode: appliedCoupon?.code || null,
    manualCouponFreeShipping: appliedCoupon?.type === "Flat Shipping Off",
    preferManualCoupon,
  });

  const isReferralCouponApplied = Boolean(
    appliedCoupon?.isReferralCoupon &&
      !discountResolution.firstOrderApplied &&
      discountResolution.effectiveCouponDiscount > 0
  );
  const subtotalAfterCoupon = Math.max(0, totalValue - discountResolution.totalDiscount);

  const walletRedemption = computeWalletAndCoinRedemptionMath({
    subtotal: totalValue,
    subtotalAfterCoupon,
    availableCash: walletCashAvail,
    availableCoins: alphaCoinsAvail,
    hasReferralCoupon: isReferralCouponApplied,
    hasFirstOrderOffer: discountResolution.firstOrderApplied,
    useWalletCash,
    useAlphaCoins,
    config: walletConfig,
  });

  const totalDiscount = Math.min(
    totalValue,
    discountResolution.totalDiscount + walletRedemption.totalWalletAndCoinDiscount
  );
  const discountedSubtotal = Math.max(0, totalValue - totalDiscount);

  const isFreeDeliveryByThreshold = billingSettings.freeDeliveryThreshold > 0 && discountedSubtotal >= billingSettings.freeDeliveryThreshold;
  const isFreeDeliveryByCoupon = discountResolution.freeShippingByCoupon;
  const deliveryCost = (isFreeDeliveryByThreshold || isFreeDeliveryByCoupon) ? 0 : billingSettings.deliveryFee;
  const grandTotal = discountedSubtotal + deliveryCost + billingSettings.packagingFee + billingSettings.tax;
  const amountToFreeDelivery = Math.max(0, billingSettings.freeDeliveryThreshold - discountedSubtotal);

  return (
    <main className={`min-h-screen bg-black text-white ${isNativeApp ? "pb-44" : "pb-32"}`}>
      {/* Header */}
      <header className="sticky top-0 z-50 bg-zinc-950/90 backdrop-blur-md border-b border-zinc-800 px-4 py-4 flex items-center justify-between">
        <div className="flex items-center gap-3">
          <button 
            onClick={() => router.back()}
            className="h-10 w-10 rounded-full bg-zinc-900 border border-zinc-800 flex items-center justify-center hover:bg-zinc-800 transition-colors text-white"
          >
            <ArrowLeft size={20} />
          </button>
          <h1 className="text-lg font-black text-white tracking-tight">Order Confirmation</h1>
        </div>
        <button 
          onClick={clearCart}
          className="text-xs font-black uppercase tracking-widest text-rose-400 hover:text-rose-300 transition-colors px-3 py-2"
        >
          Clear Cart
        </button>
      </header>

      <div className="max-w-2xl mx-auto p-4 space-y-6">
        
        {/* Real Dynamic Delivery Estimation Widget (Zero Hardcoded Data) */}
        {cart.length > 0 && (
          <DeliveryEstimateWidget
            productId={cart[0].id}
            sellerId={cart[0].seller_id}
          />
        )}

        {/* Cart Items */}
        <div className="bg-zinc-950 rounded-3xl p-4 sm:p-6 border border-zinc-800 shadow-xl">
          <div className="space-y-6">
            {cart.map((item) => {
              const outOfStock = (item.stock ?? Infinity) <= 0;
              const itemKey = item.cart_item_key || String(item.id);
              const fallbackImg =
                (item.image_url && item.image_url !== item.selected_image ? item.image_url : "") ||
                (item.images && item.images.length > 0 ? item.images[0] : "") ||
                "/official-logo-sm.png";
              const displayImg =
                item.selected_image ||
                item.image_url ||
                (item.images && item.images.length > 0 ? item.images[0] : "") ||
                "/official-logo-sm.png";

              return (
                <div key={itemKey} className={`flex gap-4 items-center ${outOfStock ? "opacity-50 grayscale" : ""}`}>
                  <div className="h-16 w-16 rounded-2xl bg-zinc-900 border border-zinc-800 overflow-hidden shrink-0 relative">
                    {displayImg ? (
                      <img
                        src={IMAGE_VARIANTS.productDetailThumb(displayImg)}
                        alt={item.name}
                        loading="lazy"
                        decoding="async"
                        onError={(e) => {
                          const imgEl = e.currentTarget;
                          if (imgEl.dataset.fallbackStep === "2") return;
                          if (imgEl.dataset.fallbackStep !== "1" && fallbackImg && fallbackImg !== displayImg) {
                            imgEl.dataset.fallbackStep = "1";
                            imgEl.src = IMAGE_VARIANTS.productDetailThumb(fallbackImg);
                          } else {
                            imgEl.dataset.fallbackStep = "2";
                            imgEl.src = "/official-logo-sm.png";
                          }
                        }}
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-zinc-500">🛒</div>
                    )}
                    {outOfStock && (
                      <div className="absolute inset-0 bg-rose-950/80 flex items-center justify-center backdrop-blur-[1px]">
                        <span className="text-[8px] font-black text-rose-300 bg-black/80 px-1 py-0.5 rounded uppercase tracking-widest leading-none">
                          OOS
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="flex-1 min-w-0">
                    <h4 className={`text-sm font-black text-white truncate ${outOfStock ? "line-through decoration-rose-500" : ""}`}>
                      {item.name}
                    </h4>

                    {(item.selected_color || item.selected_size) && (
                      <div className="flex items-center gap-1.5 mt-1 flex-wrap">
                        {item.selected_color && (
                          <span className="text-[10px] font-bold text-zinc-300 bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded-md">
                            Color: <strong className="text-white">{item.selected_color}</strong>
                          </span>
                        )}
                        {item.selected_size && (
                          <span className="text-[10px] font-bold text-zinc-300 bg-zinc-900 border border-zinc-800 px-2 py-0.5 rounded-md">
                            Size: <strong className="text-white">{item.selected_size}</strong>
                          </span>
                        )}
                        {item.selected_sku && (
                          <span className="text-[9px] font-mono text-zinc-500">
                            {item.selected_sku}
                          </span>
                        )}
                      </div>
                    )}

                    <p className="text-xs font-bold text-zinc-400 mt-1">₹{item.price}</p>
                    <div className="pt-0.5">
                      <DeliveryEstimateWidget compact productId={item.id} sellerId={item.seller_id} />
                    </div>
                    {outOfStock && (
                      <p className="text-[10px] font-bold text-rose-400 mt-0.5 uppercase tracking-widest">
                        Out of Stock
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-3 bg-zinc-900 px-3 py-1.5 rounded-xl border border-zinc-800 shrink-0">
                    <button
                      onClick={() => {
                        if (item.quantity > 1) {
                          updateQuantity(itemKey, item.quantity - 1);
                        } else {
                          removeFromCart(itemKey);
                        }
                      }}
                      className="h-6 w-6 rounded-lg bg-zinc-800 flex items-center justify-center text-white hover:bg-zinc-700 transition-colors shadow-sm cursor-pointer"
                    >
                      <Minus size={14} />
                    </button>
                    <span className="text-xs font-black w-4 text-center text-white">{item.quantity}</span>
                    <button
                      disabled={outOfStock}
                      onClick={() => updateQuantity(itemKey, item.quantity + 1)}
                      className="h-6 w-6 rounded-lg bg-zinc-800 flex items-center justify-center text-white hover:bg-zinc-700 transition-colors shadow-sm disabled:opacity-50 cursor-pointer"
                    >
                      <Plus size={14} />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Cross Sell Section */}
        {crossSellProducts.length > 0 && (
          <div className="space-y-4">
            <h3 className="text-sm font-black text-white tracking-tight px-1">Complete the Look</h3>
            <div className="flex overflow-x-auto gap-4 pb-4 no-scrollbar px-1">
              {crossSellProducts.map(product => (
                <div key={product.id} className="w-32 shrink-0 bg-zinc-950 rounded-2xl p-3 border border-zinc-800 flex flex-col gap-2 relative shadow-xl">
                  <div className="h-24 w-full rounded-xl bg-zinc-900 border border-zinc-800 overflow-hidden relative">
                    {product.images && product.images.length > 0 ? (
                      <img
                        src={IMAGE_VARIANTS.productDetailThumb(product.images[0])}
                        alt={product.name}
                        loading="lazy"
                        decoding="async"
                        className="h-full w-full object-cover"
                      />
                    ) : (
                      <div className="h-full w-full flex items-center justify-center text-zinc-500">🛒</div>
                    )}
                  </div>
                  <div>
                    <h4 className="text-[10px] font-black text-white line-clamp-2 leading-tight">{product.name}</h4>
                    <p className="text-[11px] font-bold text-zinc-400 mt-1">₹{product.price}</p>
                  </div>
                  {product.stock && product.stock > 0 ? (
                    <button 
                      onClick={() => addToCart(product, 1)}
                      className="absolute bottom-3 right-3 h-7 w-7 rounded-lg bg-white text-black flex items-center justify-center shadow-md hover:bg-zinc-200 transition-colors"
                    >
                      <Plus size={16} />
                    </button>
                  ) : (
                    <span className="text-[8px] font-black text-rose-400 uppercase tracking-widest">Out of Stock</span>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Billing Details */}
        <div className="bg-zinc-950 rounded-3xl p-5 sm:p-6 border border-zinc-800 shadow-xl">
          <h3 className="text-sm font-black text-white tracking-tight mb-4">Billing details</h3>

          {/* New User 1st Order Auto-Discount Status Card */}
          {!firstOrderLoading && firstOrderConfig.isActive && isFirstOrderEligible && firstOrderConfig.discountAmount > 0 && (
            <div className="mb-4">
              {discountResolution.firstOrderApplied ? (
                <div className={`flex items-center justify-between gap-3 rounded-2xl border p-3.5 ${
                  isOfficialTheme
                    ? "border-[#1A63F5]/65 bg-gradient-to-r from-[#EFF8FF] via-white to-[#E0F2FE]"
                    : "border-emerald-500/40 bg-emerald-950/40"
                }`}>
                  <div className="flex items-center gap-2.5 min-w-0">
                    <span
                      data-photo-overlay="true"
                      className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl text-white ${
                        isOfficialTheme ? "bg-gradient-to-br from-[#2563EB] to-[#1A63F5]" : "bg-emerald-600"
                      }`}
                    >
                      <Gift size={15} />
                    </span>
                    <div className="min-w-0">
                      <p className={`text-xs font-black flex items-center gap-1.5 ${isOfficialTheme ? "text-[#14120F]" : "text-emerald-300"}`}>
                        <CheckCircle2 size={13} className="shrink-0" />
                        <span>1st Order Offer Applied • Saved ₹{discountResolution.firstOrderDiscount}</span>
                      </p>
                      <p className={`text-[10px] font-semibold mt-0.5 ${isOfficialTheme ? "text-[#475569]" : "text-zinc-400"}`}>
                        Auto-applied for new customers ({firstOrderConfig.code})
                      </p>
                    </div>
                  </div>
                  <span className={`shrink-0 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-black uppercase ${
                    isOfficialTheme
                      ? "border-[#1A63F5]/60 bg-[#FFFFFF] text-[#1D4ED8]"
                      : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                  }`}>
                    -₹{discountResolution.firstOrderDiscount}
                  </span>
                </div>
              ) : discountResolution.supersededByBetterCoupon ? (
                <div className={`rounded-2xl border p-3 text-[11px] font-bold ${isOfficialTheme ? "border-emerald-500/40 bg-emerald-50 text-emerald-800" : "border-emerald-500/30 bg-emerald-950/25 text-emerald-300"}`}>
                  Best savings applied: Coupon <span className="font-mono font-black">{appliedCoupon?.code}</span> saves more than the ₹{firstOrderConfig.discountAmount} 1st-order offer.
                </div>
              ) : discountResolution.amountNeededForFirstOrder > 0 ? (
                <div className={`rounded-2xl border p-3.5 space-y-2 ${
                  isOfficialTheme
                    ? "border-[#1A63F5]/55 bg-[#F0F9FF]"
                    : "border-amber-400/30 bg-amber-500/10"
                }`}>
                  <div className="flex items-center justify-between gap-2">
                    <p className={`text-xs font-black flex items-center gap-1.5 ${isOfficialTheme ? "text-[#14120F]" : "text-amber-300"}`}>
                      <Gift size={14} className="shrink-0" />
                      <span>
                        Add ₹{discountResolution.amountNeededForFirstOrder} more for Flat ₹{firstOrderConfig.discountAmount} OFF!
                      </span>
                    </p>
                    <span className={`font-mono text-[10px] font-black ${isOfficialTheme ? "text-[#1D4ED8]" : "text-amber-200"}`}>
                      {firstOrderConfig.code}
                    </span>
                  </div>
                  <div className={`h-1.5 w-full overflow-hidden rounded-full ${isOfficialTheme ? "bg-[#BAE6FD]/50" : "bg-zinc-800"}`}>
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-[#1A63F5] to-[#10B981] transition-all duration-300"
                      style={{
                        width: `${Math.min(100, Math.round((totalValue / Math.max(1, firstOrderConfig.minOrderAmount)) * 100))}%`,
                      }}
                    />
                  </div>
                </div>
              ) : null}
            </div>
          )}

          {/* Promo / Coupon Code Section */}
          <div className="mb-4 pb-4 border-b border-zinc-800/80">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-black uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                <Tag className="w-3.5 h-3.5 text-emerald-400" />
                <span>Promo / Friend Referral Code</span>
              </span>
              {appliedCoupon && (
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  className="text-[10px] font-bold text-rose-400 hover:text-rose-300 underline cursor-pointer"
                >
                  Remove
                </button>
              )}
            </div>

            {appliedCoupon ? (
              <div className="flex items-center justify-between p-3 rounded-2xl bg-emerald-950/40 border border-emerald-800/60 text-emerald-300">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="font-mono font-black text-xs uppercase tracking-wider bg-emerald-900/60 px-2 py-0.5 rounded-lg border border-emerald-700/60 text-emerald-200">
                    {appliedCoupon.code}
                  </span>
                  <span className="text-xs font-bold truncate">
                    Saved ₹{couponDiscount} ({appliedCoupon.discount})
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleRemoveCoupon}
                  className="text-xs font-black text-rose-400 hover:text-rose-300 ml-2 cursor-pointer p-1"
                >
                  <X size={14} />
                </button>
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex gap-2">
                  <input
                    type="text"
                    placeholder="ENTER COUPON CODE"
                    value={couponInput}
                    onChange={(e) => {
                      setCouponInput(e.target.value.toUpperCase());
                      setCouponError("");
                    }}
                    onKeyDown={(e) => {
                      if (e.key === "Enter") {
                        e.preventDefault();
                        applyCouponCode(couponInput);
                      }
                    }}
                    className="flex-1 rounded-xl bg-zinc-900 border border-zinc-700 px-3.5 py-2 text-xs font-mono font-bold text-white placeholder-zinc-500 uppercase outline-none focus:border-white transition-colors"
                  />
                  <button
                    type="button"
                    disabled={!couponInput.trim() || isValidatingCoupon}
                    onClick={() => applyCouponCode(couponInput)}
                    className="px-4 py-2 rounded-xl bg-white text-black font-black text-xs uppercase tracking-wider hover:bg-zinc-200 disabled:opacity-40 transition-all cursor-pointer shadow-md shadow-white/10"
                  >
                    {isValidatingCoupon ? "..." : "Apply"}
                  </button>
                </div>

                {couponError && (
                  <p className="text-[11px] font-bold text-rose-400 flex items-center gap-1">
                    <span>⚠️</span> {couponError}
                  </p>
                )}

                {couponSuccess && (
                  <p className="text-[11px] font-bold text-emerald-400 flex items-center gap-1">
                    <span>✓</span> {couponSuccess}
                  </p>
                )}

                {availableCoupons.length > 0 && (
                  <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                    <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest mr-1">Available:</span>
                    {availableCoupons.slice(0, 3).map((c) => (
                      <button
                        key={c.code}
                        type="button"
                        onClick={() => applyCouponCode(c.code)}
                        className="text-[10px] font-mono font-black uppercase px-2 py-0.5 rounded-lg bg-zinc-900 border border-zinc-700/80 hover:border-emerald-500 text-emerald-400 hover:text-emerald-300 transition-all cursor-pointer"
                      >
                        {c.code} ({c.discount})
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>

          <WalletAndCoinsCheckoutPanel
            isLoggedIn={Boolean(user)}
            walletCash={walletCashAvail}
            alphaCoins={alphaCoinsAvail}
            coinsPerRupee={walletConfig.coins_per_rupee}
            redemption={walletRedemption}
            useWalletCash={useWalletCash}
            onToggleWalletCash={setUseWalletCash}
            useAlphaCoins={useAlphaCoins}
            onToggleAlphaCoins={setUseAlphaCoins}
            showFirstOrderVsFriendSwitch={Boolean(
              discountResolution.firstOrderQualified && appliedCoupon?.isReferralCoupon
            )}
            firstOrderCode={firstOrderConfig.code}
            firstOrderAmount={firstOrderConfig.discountAmount}
            friendCouponCode={appliedCoupon?.code || null}
            friendCouponAmount={couponDiscount}
            preferManualCoupon={preferManualCoupon}
            onSelectOfferMode={(useFriend) => {
              setPreferManualCoupon(useFriend);
              if (useFriend) setUseWalletCash(false);
            }}
          />
          
          <div className="space-y-3">
            <div className="flex items-center justify-between text-sm">
              <span className="font-bold text-zinc-400">Subtotal</span>
              <span className={`font-black ${totalDiscount > 0 ? 'text-zinc-500 line-through' : 'text-white'}`}>₹{totalValue}</span>
            </div>
            
            {offerApplied && cartOffer && (
              <div className="flex items-center justify-between text-sm">
                <span className="font-bold text-white flex items-center gap-2">
                  🎉 {cartOffer.percentage}% Off
                  <span className="bg-white/10 text-white border border-white/20 text-[9px] uppercase tracking-widest px-2 py-0.5 rounded-full font-black">Applied</span>
                </span>
                <span className="font-black text-white">-₹{discountAmount}</span>
              </div>
            )}

            {discountResolution.firstOrderApplied && discountResolution.firstOrderDiscount > 0 && (
              <div className="flex items-center justify-between text-sm text-emerald-400">
                <span className="font-bold flex items-center gap-1.5">
                  🎁 1st Order Discount ({firstOrderConfig.code})
                </span>
                <span className="font-black">-₹{discountResolution.firstOrderDiscount}</span>
              </div>
            )}

            {appliedCoupon && discountResolution.effectiveCouponDiscount > 0 && (
              <div className="flex items-center justify-between text-sm text-emerald-400">
                <span className="font-bold flex items-center gap-1.5">
                  {appliedCoupon.isReferralCoupon ? "🤝 Friend Coupon" : "🏷️ Coupon"} ({appliedCoupon.code})
                </span>
                <span className="font-black">-₹{discountResolution.effectiveCouponDiscount}</span>
              </div>
            )}

            {walletRedemption.walletCashUsed > 0 && (
              <div className="flex items-center justify-between text-sm text-[#1A63F5]">
                <span className="font-bold flex items-center gap-1.5">
                  💳 ZebAlpha Wallet Cash
                </span>
                <span className="font-black">-₹{walletRedemption.walletCashUsed}</span>
              </div>
            )}

            {walletRedemption.alphaCoinsDiscountRupees > 0 && (
              <div className="flex items-center justify-between text-sm text-[#15803D]">
                <span className="font-bold flex items-center gap-1.5">
                  🪙 Alpha Coins ({walletRedemption.alphaCoinsUsed} Coins)
                </span>
                <span className="font-black">-₹{walletRedemption.alphaCoinsDiscountRupees}</span>
              </div>
            )}
            
            <div className="flex items-center justify-between text-sm">
              <span className="font-bold text-zinc-400 flex items-center gap-2">
                Delivery
                {deliveryCost === 0 && <span className="bg-white/10 text-white text-[9px] uppercase tracking-widest px-2 py-0.5 rounded-full font-black">Free</span>}
              </span>
              <div className="flex items-center gap-2">
                {deliveryCost === 0 ? (
                  <>
                    <span className="text-zinc-500 line-through font-bold text-xs">₹{billingSettings.deliveryFee}</span>
                    <span className="font-black text-white">FREE</span>
                  </>
                ) : (
                  <span className="font-black text-white">₹{deliveryCost}</span>
                )}
              </div>
            </div>
            
            {amountToFreeDelivery > 0 && (
              <div className="bg-zinc-900 p-2.5 rounded-xl border border-zinc-800">
                <p className="text-[10px] font-bold text-zinc-300 leading-tight">
                  Add items worth <span className="text-white font-black">₹{amountToFreeDelivery}</span> for <strong className="text-white">Free Delivery</strong>
                </p>
              </div>
            )}

            <div className="flex items-center justify-between text-sm">
              <span className="font-bold text-zinc-400">Packaging Fee</span>
              <div className="flex items-center gap-2">
                {billingSettings.packagingFee === 0 ? (
                  <span className="font-black text-white">FREE</span>
                ) : (
                  <span className="font-black text-white">₹{billingSettings.packagingFee}</span>
                )}
              </div>
            </div>

            <div className="flex items-center justify-between text-sm">
              <span className="font-bold text-zinc-400">Taxes</span>
              <span className="font-black text-white">₹{billingSettings.tax}</span>
            </div>

            <div className="pt-4 border-t border-zinc-800 flex items-center justify-between">
              <span className="font-black text-white text-base">Total</span>
              <span className="font-black text-white text-xl">₹{grandTotal}</span>
            </div>
          </div>
        </div>

      </div>

      {/* Bottom Sticky Bar */}
      <div
        className={`fixed left-0 right-0 z-40 backdrop-blur-md border-t shadow-2xl transition-all ${
          isNativeApp ? "bottom-[68px] pb-1" : "bottom-0"
        } ${
          isOfficialTheme
            ? "bg-[#FFFFFF]/96 border-[#93C5FD]"
            : "bg-zinc-950/95 border-zinc-800"
        }`}
      >
        <div className="max-w-2xl mx-auto flex items-center justify-between px-5 py-3.5">
          <div className="flex flex-col">
            <span className={`text-xs font-bold ${isOfficialTheme ? "text-[#475569]" : "text-zinc-400"}`}>Item Total</span>
            <span className={`text-xl font-black tracking-tight ${isOfficialTheme ? "text-[#14120F]" : "text-white"}`}>₹{grandTotal}</span>
          </div>
          <button 
            disabled={cart.filter(item => (item.stock ?? Infinity) > 0).length === 0}
            onClick={() => {
              const qp = new URLSearchParams();
              if (appliedCoupon?.code) qp.set("coupon", appliedCoupon.code);
              if (preferManualCoupon) qp.set("preferCoupon", "1");
              if (useWalletCash && walletRedemption.walletCashEligible) qp.set("useWallet", "1");
              if (useAlphaCoins && walletRedemption.alphaCoinsEligible) qp.set("useCoins", "1");
              const qs = qp.toString();
              router.push(qs ? `/checkout?${qs}` : "/checkout");
            }}
            data-photo-overlay={isOfficialTheme ? "true" : undefined}
            style={
              isOfficialTheme && cart.filter(item => (item.stock ?? Infinity) > 0).length > 0
                ? {
                    background: "var(--dems-btn-primary-bg, #1A63F5)",
                    color: "var(--dems-btn-primary-text, #FFFFFF)",
                    borderColor: "var(--dems-border, #1D4ED8)",
                  }
                : undefined
            }
            className={`transition-all px-9 sm:px-12 py-3.5 sm:py-4 rounded-2xl font-black text-sm sm:text-base tracking-wide shadow-xl active:scale-95 min-w-[160px] text-center cursor-pointer ${
              cart.filter(item => (item.stock ?? Infinity) > 0).length === 0
                ? "bg-zinc-800 text-zinc-500 cursor-not-allowed"
                : isOfficialTheme
                ? "bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] text-white border border-[#1A63F5]/60 shadow-[0_6px_18px_rgba(26,99,245,0.3)]"
                : "bg-white text-black hover:bg-zinc-200 shadow-white/10"
            }`}
          >
            {cart.filter(item => (item.stock ?? Infinity) > 0).length === 0 ? "Out of Stock" : "Proceed to Checkout →"}
          </button>
        </div>
      </div>
    </main>
  );
}
