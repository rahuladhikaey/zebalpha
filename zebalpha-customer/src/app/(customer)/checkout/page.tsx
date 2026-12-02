"use client";

export const dynamic = "force-dynamic";

import { FormEvent, useState, useEffect, Suspense, useRef } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { supabase } from "@/lib/supabaseClient";
import { useAuth } from "@/context/AuthContext";
import { useCart } from "@/context/CartContext";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Tag, Check, X, Truck, Gift, CheckCircle2, Info } from "lucide-react";
import { DeliveryEstimateWidget } from "@/components/DeliveryEstimateWidget";
import { useOfficialTheme } from "@/lib/platform";
import { useFirstOrderOffer, clearFirstOrderOfferCache } from "@/hooks/useFirstOrderOffer";
import { resolveOrderDiscounts } from "@/lib/firstOrderOffer";
import {
  getOrCreateRecommendationSessionId,
  getRecommendationPlatform,
} from "@/lib/recommendationClient";
import { getActiveMarketingAttribution } from "@/components/marketing/InfluencerRefTracker";
import {
  getStoredFriendReferralCode,
  clearStoredFriendReferralCode,
} from "@/components/marketing/FriendReferralTracker";
import {
  DEFAULT_REFERRAL_WALLET_CONFIG,
  ReferralWalletConfig,
  computeWalletAndCoinRedemptionMath,
} from "@/lib/referralWalletTypes";
import { WalletAndCoinsCheckoutPanel } from "@/components/checkout/WalletAndCoinsCheckoutPanel";

const normalizeAddressFromRecord = (record: any) => {
  const addressLine = record?.address_line || record?.address_line1 || record?.address_line2 || "";
  const lineParts = (addressLine || "").split(",").map((part: string) => part.trim()).filter(Boolean);

  return {
    name: record?.name || record?.recipient_name || record?.full_name || "",
    phone: record?.phone || record?.contact_number || record?.mobile || "",
    village: record?.city || record?.village || record?.town || lineParts[0] || "",
    postOffice: record?.post_office || record?.state || record?.address_line2 || lineParts[1] || "",
    pincode: record?.pincode || record?.pin_code || record?.postal_code || "",
    addressDetail: record?.landmark || record?.address_detail || record?.addressDetail || record?.extra_details || "",
  };
};

const buildAddressPayload = (values: any, user: any = null) => ({
  user_id: user?.id || null,
  user_email: user?.email || null,
  name: values.name || "",
  phone: values.phone || "",
  address_line: [values.village, values.postOffice].filter(Boolean).join(", "),
  address_line1: values.village || "",
  address_line2: values.postOffice || "",
  city: values.village || "",
  pincode: values.pincode || "",
  landmark: values.addressDetail || "",
  is_default: true,
  saved_at: new Date().toISOString(),
});

function CheckoutContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialMethod = searchParams.get("method")?.toUpperCase() === "COD" ? "COD" : "ONLINE";

  const { user, loading: authLoading } = useAuth();
  const isNativeApp = useOfficialTheme();

  const isBuyNow = searchParams.get("buyNow") === "true";
  const { cart: contextCart, totalValue: contextTotalValue, clearCart } = useCart();
  const [buyNowItem, setBuyNowItem] = useState<any>(null);
  const [isLoadingProduct, setIsLoadingProduct] = useState(isBuyNow);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [village, setVillage] = useState("");
  const [postOffice, setPostOffice] = useState("");
  const [pincode, setPincode] = useState("");
  const [addressDetail, setAddressDetail] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const orderPlacedRef = useRef(false);
  const [paymentMethod, setPaymentMethod] = useState<"ONLINE" | "COD">(initialMethod);

  // Saved Address UI state
  const [useSavedAddress, setUseSavedAddress] = useState(false);

  // Card membership UI states
  const [hasMembershipCard, setHasMembershipCard] = useState(false);
  const [cardNumber, setCardNumber] = useState("");
  const [cardValidated, setCardValidated] = useState(false);
  const [cardError, setCardError] = useState("");
  const [appliedCardType, setAppliedCardType] = useState<string | null>(null);

  // Billing Settings State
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
  const [preferManualCoupon, setPreferManualCoupon] = useState(
    searchParams.get("preferCoupon") === "1"
  );

  // ZebAlpha Wallet Cash & Alpha Coins State
  const [walletConfig, setWalletConfig] = useState<ReferralWalletConfig>(
    DEFAULT_REFERRAL_WALLET_CONFIG
  );
  const [walletCashAvail, setWalletCashAvail] = useState(0);
  const [alphaCoinsAvail, setAlphaCoinsAvail] = useState(0);
  const [useWalletCash, setUseWalletCash] = useState(
    searchParams.get("useWallet") === "1"
  );
  const [useAlphaCoins, setUseAlphaCoins] = useState(
    searchParams.get("useCoins") === "1"
  );
  const autoAppliedRef = useRef(false);

  const productId = searchParams.get("productId");
  const quantity = parseInt(searchParams.get("quantity") || "1");

  // 1. Fetch Store Settings & Active Coupons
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
      } catch (err) {
        console.error("Error fetching billing settings", err);
      }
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
      } catch (err) {
        console.error("Error fetching cart offer", err);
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

        // Check if coupon code was passed in URL, sessionStorage, or ?fref= tracker
        const passedCoupon =
          searchParams.get("coupon") ||
          (typeof window !== "undefined"
            ? sessionStorage.getItem("applied_coupon") || getStoredFriendReferralCode()
            : "");
        if (passedCoupon) {
          setCouponInput(passedCoupon.toUpperCase());
        }
      } catch (err) {
        console.warn("Notice loading coupons from DB:", err);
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
  }, []);

  // 2. Fetch saved address reactively whenever user is ready
  useEffect(() => {
    if (authLoading) return;

    const fetchSavedAddress = async () => {
      try {
        let addressRecord: any = null;

        if (user) {
          const userEmail = (user?.email || "").trim().toLowerCase();
          let query = supabase.from("user_addresses").select("*");

          if (user.id && userEmail) {
            query = query.or(`user_id.eq.${user.id},user_email.ilike.${userEmail}`);
          } else if (user.id) {
            query = query.eq("user_id", user.id);
          } else if (userEmail) {
            query = query.ilike("user_email", userEmail);
          }

          const { data, error } = await query
            .order("saved_at", { ascending: false })
            .limit(1)
            .maybeSingle();

          if (data && !error) {
            addressRecord = data;
          }
        }

        if (addressRecord) {
          const saved = normalizeAddressFromRecord(addressRecord);
          const resolvedName = saved.name || user?.user_metadata?.full_name || user?.user_metadata?.name || "";
          const resolvedPhone = saved.phone || user?.user_metadata?.phone || "";

          if (resolvedName) setName(resolvedName);
          if (resolvedPhone) setPhone(resolvedPhone);
          if (saved.village) setVillage(saved.village);
          if (saved.postOffice) setPostOffice(saved.postOffice);
          if (saved.pincode) setPincode(saved.pincode);
          if (saved.addressDetail) setAddressDetail(saved.addressDetail);
          setUseSavedAddress(true);
        } else {
          // Fallback to localStorage
          if (typeof window !== "undefined") {
            const savedLocal = window.localStorage.getItem("zebalpha-user-address") || window.localStorage.getItem("asali-swad-user-address");
            if (savedLocal) {
              try {
                const parsed = JSON.parse(savedLocal);
                if (parsed.name) setName(parsed.name);
                if (parsed.phone) setPhone(parsed.phone);
                if (parsed.village) setVillage(parsed.village);
                if (parsed.postOffice || parsed.post_office) setPostOffice(parsed.postOffice || parsed.post_office);
                if (parsed.pincode) setPincode(parsed.pincode);
                if (parsed.addressDetail || parsed.address_detail) setAddressDetail(parsed.addressDetail || parsed.address_detail);
                setUseSavedAddress(true);
              } catch (e) { }
            } else if (user) {
              const defaultName = user?.user_metadata?.full_name || user?.user_metadata?.name || "";
              const defaultPhone = user?.user_metadata?.phone || "";
              if (defaultName) setName(defaultName);
              if (defaultPhone) setPhone(defaultPhone);
            }
          }
        }
      } catch (err) {
        console.error("Error fetching saved address in checkout:", err);
      }
    };

    fetchSavedAddress();

    // Preload Razorpay SDK and prefetch order success page in background for zero-latency checkout
    loadRazorpay();
    try {
      router.prefetch('/order-success');
    } catch (e) { }
  }, [user, authLoading, router]);

  // 3. Auto-check for VIP / Alpha Membership card
  useEffect(() => {
    if (authLoading || !user) return;

    const checkCardMembership = async () => {
      try {
        const userEmail = (user?.email || "").trim().toLowerCase();
        const { data: application } = await supabase
          .from("card_applications")
          .select("*")
          .or(`user_email.ilike.${userEmail},email.ilike.${userEmail}${user.id ? `,user_id.eq.${user.id}` : ""}`)
          .eq("status", "APPROVED")
          .order("approved_at", { ascending: false })
          .limit(1)
          .maybeSingle();

        if (application) {
          setCardNumber(application.card_number);
          setHasMembershipCard(true);
          setCardValidated(true);
          setAppliedCardType(application.card_type);
        }
      } catch (e) {
        console.warn("Card membership auto-check notice:", e);
      }
    };

    checkCardMembership();
  }, [user, authLoading]);

  useEffect(() => {
    if (isBuyNow && productId) {
      // 1. Instant zero-latency hydrate from sessionStorage (preserves exact selected size, color & variant price)
      try {
        if (typeof window !== "undefined") {
          const raw = window.sessionStorage.getItem("zebalpha_buy_now_item_v1");
          if (raw) {
            const parsed = JSON.parse(raw);
            if (parsed && String(parsed.id) === String(productId)) {
              setBuyNowItem({ ...parsed, quantity: quantity || parsed.quantity || 1 });
              setIsLoadingProduct(false);
              return;
            }
          }
        }
      } catch {}

      // 2. Fallback to Supabase if opened directly via URL without sessionStorage
      const fetchProduct = async () => {
        setIsLoadingProduct(true);
        try {
          const { data, error } = await supabase
            .from("products")
            .select("*")
            .eq("id", productId)
            .maybeSingle();

          if (data) {
            setBuyNowItem({ ...data, quantity });
          } else if (error) {
            setMessage("Could not load product details.");
          }
        } catch (err) {
          console.error(err);
        } finally {
          setIsLoadingProduct(false);
        }
      };
      fetchProduct();
    }
  }, [isBuyNow, productId, quantity]);

  const freeItems = cardValidated
    ? appliedCardType === "Gold"
      ? []
      : [

      ]
    : [];

  const baseCart = isBuyNow ? (buyNowItem ? [buyNowItem] : []) : contextCart;
  const inStockBaseCart = baseCart.filter(item => (item.stock ?? Infinity) > 0);
  const outOfStockItems = baseCart.filter(item => (item.stock ?? Infinity) <= 0);

  // Manual Code-based Offers (No longer from admin panel)
  const manualOfferActive = true;
  const manualOfferTrigger = "Motor and Chola";
  const manualOfferFreeItem = "'Motor and Chola'-dal fry bori (100g)";

  const hasMainProduct = cardValidated && manualOfferActive && inStockBaseCart.some(
    item => item.name.includes(manualOfferTrigger)
  );

  const specialOfferItems = hasMainProduct
    ? [
      {
        id: `offer_free_manual`,
        name: `Free ${manualOfferFreeItem} 🎁`,
        price: 0,
        quantity: 1
      }
    ]
    : [];

  const cart = [
    ...inStockBaseCart,
    ...freeItems,
    ...specialOfferItems
  ];

  const totalValue = isBuyNow
    ? (buyNowItem && (buyNowItem.stock ?? Infinity) > 0 ? buyNowItem.price * quantity : 0)
    : contextTotalValue;

  const {
    config: firstOrderConfig,
    eligible: isFirstOrderEligible,
    alreadyOrdered: firstOrderAlreadyUsed,
    loading: firstOrderLoading,
  } = useFirstOrderOffer({ phone, paymentMethod });

  // Offer discount applies ONLY on subtotal (item prices)
  const offerApplied = Boolean(cartOffer && cartOffer.isActive && cartOffer.threshold > 0 && totalValue >= cartOffer.threshold && cartOffer.percentage > 0);
  const discountAmount = offerApplied && cartOffer ? Math.round(totalValue * cartOffer.percentage / 100) : 0;

  // Resolve best discount (First Order ₹100 OFF vs Friend/Manual Coupon — never double-stacked)
  const discountResolution = resolveOrderDiscounts({
    subtotal: totalValue,
    firstOrderEligible: !firstOrderLoading && isFirstOrderEligible,
    firstOrderConfig,
    paymentMethod,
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

  // Calculate final totals based on billing settings
  const isFreeDeliveryByThreshold = billingSettings.freeDeliveryThreshold > 0 && discountedSubtotal >= billingSettings.freeDeliveryThreshold;
  const isFreeDeliveryByCoupon = discountResolution.freeShippingByCoupon;
  const deliveryCost = (isFreeDeliveryByThreshold || isFreeDeliveryByCoupon) ? 0 : billingSettings.deliveryFee;
  const grandTotal = discountedSubtotal + deliveryCost + billingSettings.packagingFee + billingSettings.tax;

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
        // Validate against Customer Friend Referral Coupons on server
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
            phone: phone || null,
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
          setUseWalletCash(false);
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

  // Auto-apply prefilled coupon passed from Cart (?coupon=) or Friend link (?fref=) once cart total is ready
  useEffect(() => {
    if (autoAppliedRef.current) return;
    if (totalValue > 0 && couponInput.trim() && !appliedCoupon && !isValidatingCoupon) {
      autoAppliedRef.current = true;
      applyCouponCode(couponInput.trim());
    }
  }, [totalValue, couponInput, appliedCoupon, isValidatingCoupon]);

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

  // Keep coupon discount updated if totalValue changes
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

  const handleValidateCard = async (e?: React.MouseEvent) => {
    if (e) e.preventDefault();
    setCardError("");
    setCardValidated(false);
    setAppliedCardType(null);

    if (!cardNumber.trim()) {
      setCardError("Please enter your card number.");
      return;
    }

    const searchCard = cardNumber.trim().toUpperCase();

    // 1. Fetch card application from Supabase
    try {
      const { data: appData, error } = await supabase
        .from('card_applications')
        .select('*')
        .or(`card_number.ilike.${searchCard},user_email.ilike.${searchCard}`)
        .eq('status', 'APPROVED')
        .maybeSingle();

      if (appData) {
        setCardValidated(true);
        setAppliedCardType(appData.card_type || "Alpha Silver");
        return;
      }
    } catch (e) {
      console.warn("Supabase card lookup error:", e);
    }

    // 2. LocalStorage fallback
    if (typeof window !== "undefined") {
      try {
        const stored = localStorage.getItem("zebalpha-card-applications") || localStorage.getItem("asali-swad-card-applications");
        if (stored) {
          const list = JSON.parse(stored);
          const found = list.find((a: any) =>
            (a.cardNumber || a.card_number || "").toUpperCase() === searchCard ||
            (a.email || a.user_email || "").toUpperCase() === searchCard
          );
          if (found && (found.status === "APPROVED" || !found.status)) {
            setCardValidated(true);
            setAppliedCardType(found.cardType || found.card_type || "Alpha Silver");
            return;
          }
        }
      } catch (e) { }
    }

    setCardError("Invalid or unverified Alpha Card number. Please check your card number.");
  };

  const loadRazorpay = () => {
    return new Promise((resolve) => {
      if (typeof window === "undefined") {
        resolve(false);
        return;
      }
      if ((window as any).Razorpay) {
        resolve(true);
        return;
      }
      let script = document.querySelector('script[src="https://checkout.razorpay.com/v1/checkout.js"]') as HTMLScriptElement;
      if (!script) {
        script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.async = true;
        document.body.appendChild(script);
      }

      let checkCount = 0;
      const interval = setInterval(() => {
        checkCount++;
        if ((window as any).Razorpay) {
          clearInterval(interval);
          resolve(true);
        } else if (checkCount >= 30) {
          clearInterval(interval);
          resolve(!!(window as any).Razorpay);
        }
      }, 100);

      script.addEventListener("load", () => {
        clearInterval(interval);
        resolve(true);
      });
      script.addEventListener("error", () => {
        clearInterval(interval);
        resolve(false);
      });
    });
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();

    // Double-submit guard: prevent duplicate orders from retries or re-renders
    if (orderPlacedRef.current) return;

    if (!name || !phone || !village || !postOffice || !pincode || !addressDetail) {
      setMessage("Please fill in all delivery details to proceed.");
      return;
    }

    if (!cart.length) {
      setMessage("Your cart is empty. Add products before checking out.");
      return;
    }

    // Synchronously lock immediately to prevent duplicate orders from fast double-clicks
    orderPlacedRef.current = true;
    setSaving(true);
    const fullAddress = `Vill: ${village}, P.O: ${postOffice}, Pin: ${pincode}, Info: ${addressDetail}`;

    try {
      const { data: { session } } = await supabase.auth.getSession();
      const userId = session?.user?.id;
      const userEmail = session?.user?.email;

      const saveUserAddress = async () => {
        const { data: { session } } = await supabase.auth.getSession();

        // Save to localStorage
        if (typeof window !== "undefined") {
          try {
            const localObj = {
              name,
              phone,
              village,
              postOffice,
              pincode,
              addressDetail
            };
            window.localStorage.setItem("zebalpha-user-address", JSON.stringify(localObj));
          } catch (e) { }
        }

        if (session?.user?.id) {
          const addressPayload = buildAddressPayload({ name, phone, village, postOffice, pincode, addressDetail }, session.user);
          const { data: existingRows } = await supabase
            .from('user_addresses')
            .select('id')
            .eq('user_id', session.user.id)
            .limit(1);

          if (existingRows && existingRows.length > 0) {
            const { error } = await supabase
              .from('user_addresses')
              .update(addressPayload)
              .eq('user_id', session.user.id);

            if (error) console.error('Error updating address:', error);
          } else {
            const { error } = await supabase
              .from('user_addresses')
              .insert([addressPayload]);

            if (error) console.error('Error saving address:', error);
          }
        }
      };

      const shippingAddressObj = {
        name: name,
        phone: phone,
        address: fullAddress,
        address_line1: village || "City",
        address_line2: postOffice || "Area",
        city: village,
        state: postOffice,
        pincode: pincode,
        landmark: addressDetail
      };

      if (paymentMethod === "COD") {
        // Handle COD Flow (Try local API route first, remote fallback second)
        const codPayload = {
          customer_name: name,
          phone: phone,
          address: fullAddress,
          city: village,
          state: postOffice,
          pincode: pincode,
          shipping_address: shippingAddressObj,
          items: cart,
          total: grandTotal,
          subtotal: totalValue,
          delivery_fee: deliveryCost,
          shipping_charge: deliveryCost,
          platform_fee: billingSettings.packagingFee,
          handling_fee: billingSettings.packagingFee,
          tax: billingSettings.tax,
          user_id: userId,
          user_email: userEmail || null,
          applyAsCard: cardValidated,
          couponCode: discountResolution.effectiveCouponCode || "",
          preferManualCoupon,
          useWalletCash: useWalletCash && walletRedemption.walletCashEligible,
          useAlphaCoins: useAlphaCoins && walletRedemption.alphaCoinsEligible,
          discount: totalDiscount,
          sessionId: getOrCreateRecommendationSessionId(),
          platform: getRecommendationPlatform(),
          ...getActiveMarketingAttribution(),
        };

        let responseData: any = null;

        try {
          const localRes = await fetch("/api/checkout/cod", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(codPayload),
          });
          if (localRes.ok) {
            responseData = await localRes.json();
          } else {
            responseData = await localRes.json().catch(() => null);
          }
        } catch (localErr) {
          console.warn("Local COD API fetch notice, trying remote fallback:", localErr);
        }

        if (!responseData?.success && process.env.NEXT_PUBLIC_API_URL) {
          try {
            const remoteRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/checkout/cod`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(codPayload),
            });
            if (remoteRes.ok) {
              responseData = await remoteRes.json();
            } else if (!responseData) {
              responseData = await remoteRes.json().catch(() => null);
            }
          } catch (remoteErr) {
            console.error("Remote COD API fetch error:", remoteErr);
          }
        }

        if (responseData && responseData.success) {
          orderPlacedRef.current = true;
          clearFirstOrderOfferCache();
          clearStoredFriendReferralCode();
          if (typeof window !== "undefined") sessionStorage.removeItem("applied_coupon");
          if (!isBuyNow) clearCart();
          saveUserAddress().catch((err) => console.warn("Background address save notice:", err));
          const successUrl = `/order-success?order_id=${responseData.orderId || responseData.orderNumber}`;
          if (typeof window !== "undefined") {
            window.location.href = successUrl;
          } else {
            router.push(successUrl);
          }
        } else {
          orderPlacedRef.current = false;
          setMessage(responseData?.error ? `Could not place COD order: ${responseData.error}` : "Could not place COD order. Please try again.");
          setSaving(false);
        }
      } else {
        // Handle Online Flow (Razorpay)
        let sdkLoaded = await loadRazorpay();
        if (!sdkLoaded) {
          // Retry once in case of slow script initialization
          await new Promise((r) => setTimeout(r, 500));
          sdkLoaded = await loadRazorpay();
        }

        if (!sdkLoaded && !(window as any).Razorpay) {
          setMessage("Razorpay SDK failed to load. Please check your internet connection.");
          setSaving(false);
          return;
        }

        // 1. Create Order: try local Next.js API first (fast & reliable), then remote backend URL
        let orderData: any = null;
        let createOrderError = "";

        const createOrderPayload = {
          amount: grandTotal,
          items: cart,
          user_id: userId,
          user_email: userEmail || null,
          phone: phone,
          couponCode: discountResolution.effectiveCouponCode || "",
          preferManualCoupon,
          useWalletCash: useWalletCash && walletRedemption.walletCashEligible,
          useAlphaCoins: useAlphaCoins && walletRedemption.alphaCoinsEligible,
          delivery_fee: deliveryCost,
          platform_fee: billingSettings.packagingFee,
          tax: billingSettings.tax,
        };

        try {
          const localRes = await fetch("/api/checkout/create-order", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify(createOrderPayload),
          });
          if (localRes.ok) {
            orderData = await localRes.json();
          } else {
            const errJson = await localRes.json().catch(() => null);
            createOrderError = errJson?.error || `HTTP ${localRes.status}`;
          }
        } catch (e: any) {
          console.warn("Local create-order fetch notice, falling back:", e?.message);
        }

        if (!orderData?.id && process.env.NEXT_PUBLIC_API_URL) {
          try {
            const remoteRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/checkout/create-order`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify(createOrderPayload),
            });
            if (remoteRes.ok) {
              orderData = await remoteRes.json();
            } else {
              const errJson = await remoteRes.json().catch(() => null);
              createOrderError = errJson?.error || `HTTP ${remoteRes.status}`;
            }
          } catch (e: any) {
            console.error("Remote create-order fetch error:", e?.message);
          }
        }

        const razorpayOrderId = orderData?.id || orderData?.orderId;
        if (!razorpayOrderId) {
          setMessage(createOrderError || "Unable to initiate payment session with gateway. Please choose Cash on Delivery or try again.");
          setSaving(false);
          return;
        }

        const amountInPaise = orderData?.amount || Math.round(grandTotal * 100);

        // Active Razorpay key
        const activeRazorpayKey = (orderData?.key || orderData?.keyId || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();

        if (!activeRazorpayKey) {
          setMessage("Payment gateway configuration error. Please select Cash on Delivery.");
          setSaving(false);
          return;
        }

        const options: any = {
          key: activeRazorpayKey,
          amount: amountInPaise,
          currency: orderData?.currency || "INR",
          name: "ZEBALPHA",
          description: "ZEBALPHA Order Payment",
          order_id: razorpayOrderId,
          prefill: {
            name: name,
            contact: phone,
          },
          theme: {
            color: "#000000",
          },
          handler: async function (response: any) {
            try {
              if (!response?.razorpay_signature || !response?.razorpay_payment_id) {
                setMessage("Payment verification incomplete: Missing signature from gateway.");
                setSaving(false);
                return;
              }

              const verifyPayload = {
                razorpay_order_id: response.razorpay_order_id || razorpayOrderId,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
                customer_name: name,
                phone: phone,
                address: fullAddress,
                city: village,
                state: postOffice,
                pincode: pincode,
                shipping_address: shippingAddressObj,
                items: cart,
                total: grandTotal,
                subtotal: totalValue,
                delivery_fee: deliveryCost,
                shipping_charge: deliveryCost,
                platform_fee: billingSettings.packagingFee,
                handling_fee: billingSettings.packagingFee,
                tax: billingSettings.tax,
                user_id: userId,
                user_email: userEmail || null,
                applyAsCard: cardValidated,
                couponCode: discountResolution.effectiveCouponCode || "",
                preferManualCoupon,
                useWalletCash: useWalletCash && walletRedemption.walletCashEligible,
                useAlphaCoins: useAlphaCoins && walletRedemption.alphaCoinsEligible,
                discount: totalDiscount,
                sessionId: getOrCreateRecommendationSessionId(),
                platform: getRecommendationPlatform(),
                ...getActiveMarketingAttribution(),
              };

              let verifyData: any = null;

              // 1. Try local verify-payment
              try {
                const localVerify = await fetch("/api/checkout/verify-payment", {
                  method: "POST",
                  headers: { "Content-Type": "application/json" },
                  body: JSON.stringify(verifyPayload),
                });
                if (localVerify.ok) {
                  verifyData = await localVerify.json();
                }
              } catch (e) {
                console.warn("Local verify notice, trying remote:", e);
              }

              // 2. Fallback to remote backend if local wasn't successful
              if (!verifyData?.success && process.env.NEXT_PUBLIC_API_URL) {
                try {
                  const remoteVerify = await fetch(`${process.env.NEXT_PUBLIC_API_URL}/api/checkout/verify-payment`, {
                    method: "POST",
                    headers: { "Content-Type": "application/json" },
                    body: JSON.stringify(verifyPayload),
                  });
                  if (remoteVerify.ok) {
                    verifyData = await remoteVerify.json();
                  }
                } catch (e) {
                  console.error("Remote verify error:", e);
                }
              }

              if (verifyData?.success) {
                orderPlacedRef.current = true;
                clearFirstOrderOfferCache();
                clearStoredFriendReferralCode();
                if (typeof window !== "undefined") sessionStorage.removeItem("applied_coupon");
                if (!isBuyNow) clearCart();
                saveUserAddress().catch((err) => console.warn("Background address save notice:", err));
                const successUrl = `/order-success?order_id=${verifyData.orderId || verifyData.orderNumber}`;
                if (typeof window !== "undefined") {
                  window.location.href = successUrl;
                } else {
                  router.push(successUrl);
                }
              } else {
                orderPlacedRef.current = false;
                setMessage("Payment verification failed. Please contact support with payment ID: " + response.razorpay_payment_id);
                setSaving(false);
              }
            } catch (err) {
              orderPlacedRef.current = false;
              console.error("Payment verification exception:", err);
              setMessage("Error verifying payment. Please contact support.");
              setSaving(false);
            }
          },
          modal: {
            ondismiss: function () {
              orderPlacedRef.current = false;
              setSaving(false);
            }
          }
        };

        const RazorpayClass = (window as any).Razorpay;
        if (!RazorpayClass) {
          orderPlacedRef.current = false;
          setMessage("Razorpay checkout could not be opened. Please refresh and try again.");
          setSaving(false);
          return;
        }

        const paymentObject = new RazorpayClass(options);
        paymentObject.on("payment.failed", function (response: any) {
          orderPlacedRef.current = false;
          console.error("Razorpay payment failed:", response.error);
          setMessage(`Payment failed: ${response.error?.description || "Transaction declined"}`);
          setSaving(false);
        });
        paymentObject.open();
      }
    } catch (err: unknown) {
      orderPlacedRef.current = false;
      console.error(err);
      setMessage("An unexpected error occurred. Please try again.");
      setSaving(false);
    }
  };

  if (authLoading || (isBuyNow && isLoadingProduct)) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-black text-white">
        <div className="flex flex-col items-center gap-4">
          <div className="h-10 w-10 animate-spin rounded-full border-4 border-white border-t-transparent" />
          <p className="text-sm font-black uppercase tracking-widest text-zinc-400">{isBuyNow && isLoadingProduct ? "Loading Item..." : "Verifying..."}</p>
        </div>
      </main>
    );
  }

  if (!user) {
    return (
      <main className="flex min-h-screen flex-col items-center justify-center bg-black px-6 text-center text-white">
        <div className="max-w-md w-full rounded-[2.5rem] bg-zinc-950 p-10 border border-zinc-800 shadow-2xl">
          <div className="mx-auto h-20 w-20 flex items-center justify-center rounded-full bg-zinc-900 border border-zinc-800 text-3xl mb-6">🔒</div>
          <h1 className="text-2xl font-black text-white">Sign in required</h1>
          <p className="mt-3 text-zinc-400 font-medium">Please login to your account to place a boutique order.</p>
          <Link href="/login?redirect=/checkout" className="mt-10 inline-flex w-full items-center justify-center rounded-2xl bg-white px-8 py-4 text-sm font-black uppercase tracking-widest text-black shadow-xl shadow-white/10 transition hover:bg-zinc-200 active:scale-95 cursor-pointer">
            Login / Signup
          </Link>
        </div>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-black text-white overflow-x-hidden">
      <Header title="Secure Checkout" subtitle="Express Pan-India Delivery" />

      <section className="mx-auto max-w-5xl px-4 py-6 md:py-12 md:px-8">
        <div className="grid gap-8 lg:grid-cols-[1.6fr_1fr]">
          {/* Form Area */}
          <div className="rounded-[2.5rem] bg-zinc-950 p-6 md:p-10 border border-zinc-800 shadow-2xl">
            <div className="mb-10 text-center md:text-left">
              <span className="text-[10px] font-black uppercase tracking-[0.4em] text-zinc-400">Final Step</span>
              <h1 className="mt-2 text-3xl font-black text-white md:text-4xl">Delivery Details</h1>
              <p className="mt-3 text-base font-medium text-zinc-400">
                Provide your address. We'll verify and track your order.
              </p>
            </div>

            <form className="space-y-6" onSubmit={handleSubmit}>
              {useSavedAddress ? (
                /* Saved Address Presentation Box */
                <div className="rounded-[2rem] border border-zinc-700 bg-zinc-900 p-6 md:p-8 animate-in fade-in slide-in-from-top-3 duration-300 relative overflow-hidden text-left shadow-xl">
                  <div className="flex flex-col sm:flex-row items-start justify-between gap-4">
                    <div className="space-y-3">
                      <div className="flex items-center gap-2">
                        <span className="text-lg">📍</span>
                        <span className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400">Default Shipping Address</span>
                      </div>
                      <div className="space-y-1">
                        <p className="text-base font-black text-white">{name}</p>
                        <p className="text-xs font-bold text-zinc-400">{phone}</p>
                        <p className="text-xs font-bold text-zinc-300 leading-relaxed mt-2">
                          🏡 Vill: <span className="font-extrabold text-white">{village}</span>, P.O: <span className="font-extrabold text-white">{postOffice}</span>
                        </p>
                        <p className="text-xs font-bold text-zinc-300">
                          📮 Pincode: <span className="font-extrabold text-white">{pincode}</span>
                        </p>
                        <p className="text-xs font-bold text-zinc-400 italic mt-1">&ldquo;{addressDetail}&rdquo;</p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setUseSavedAddress(false)}
                      className="rounded-xl border border-zinc-700 bg-zinc-800 hover:bg-zinc-700 text-white font-black text-[9px] uppercase tracking-wider px-3.5 py-2.5 transition-all active:scale-95 shrink-0 shadow-sm cursor-pointer select-none"
                    >
                      ✏️ Change Address
                    </button>
                  </div>
                </div>
              ) : (
                /* Address Inputs (Hidden when using saved address) */
                <div className="space-y-6 animate-in fade-in duration-300">
                  {name && village && pincode && (
                    <div className="flex justify-end">
                      <button
                        type="button"
                        onClick={() => setUseSavedAddress(true)}
                        className="text-[10px] font-black text-purple-400 hover:text-purple-300 uppercase tracking-widest flex items-center gap-1 cursor-pointer"
                      >
                        ⚡ Use saved address
                      </button>
                    </div>
                  )}
                  <div className="grid gap-6 md:grid-cols-2">
                    <div className="group relative text-left">
                      <label htmlFor="fullName" className="text-[10px] font-black uppercase tracking-[0.1em] text-zinc-400 mb-2 block ml-1">Full Name</label>
                      <input
                        id="fullName"
                        required
                        value={name}
                        maxLength={20}
                        placeholder="Your name"
                        onChange={(event) => setName(event.target.value)}
                        className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-6 py-4 text-sm font-bold text-white outline-none transition-all placeholder:text-zinc-500 focus:border-white"
                      />
                    </div>

                    <div className="group relative text-left">
                      <label htmlFor="phone" className="text-[10px] font-black uppercase tracking-[0.1em] text-zinc-400 mb-2 block ml-1">Contact Number</label>
                      <input
                        id="phone"
                        required
                        type="tel"
                        pattern="[0-9]{10}"
                        maxLength={10}
                        value={phone}
                        onChange={(event) => setPhone(event.target.value)}
                        placeholder="e.g., 988363XXXX"
                        className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-6 py-4 text-sm font-bold text-white outline-none transition-all placeholder:text-zinc-500 focus:border-white"
                      />
                    </div>
                  </div>

                  <div className="grid gap-6 md:grid-cols-2">
                    <div className="group relative text-left">
                      <label htmlFor="village" className="text-[10px] font-black uppercase tracking-[0.1em] text-zinc-400 mb-2 block ml-1">City / Town</label>
                      <input
                        id="village"
                        required
                        value={village}
                        maxLength={20}
                        placeholder="City or Town name"
                        onChange={(event) => setVillage(event.target.value)}
                        className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-6 py-4 text-sm font-bold text-white outline-none transition-all placeholder:text-zinc-500 focus:border-white"
                      />
                    </div>

                    <div className="group relative text-left">
                      <label htmlFor="postOffice" className="text-[10px] font-black uppercase tracking-[0.1em] text-zinc-400 mb-2 block ml-1">State / Area</label>
                      <input
                        id="postOffice"
                        required
                        value={postOffice}
                        maxLength={20}
                        placeholder="State or Area"
                        onChange={(event) => setPostOffice(event.target.value)}
                        className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-6 py-4 text-sm font-bold text-white outline-none transition-all placeholder:text-zinc-500 focus:border-white"
                      />
                    </div>
                  </div>

                  <div className="grid gap-6 md:grid-cols-[1fr_2fr]">
                    <div className="group relative text-left">
                      <label htmlFor="pincode" className="text-[10px] font-black uppercase tracking-[0.1em] text-zinc-400 mb-2 block ml-1">Pincode</label>
                      <input
                        id="pincode"
                        required
                        type="text"
                        pattern="[0-9]{6}"
                        maxLength={6}
                        value={pincode}
                        placeholder="6-digit PIN"
                        onChange={(event) => setPincode(event.target.value)}
                        className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-6 py-4 text-sm font-bold text-white outline-none transition-all placeholder:text-zinc-500 focus:border-white"
                      />
                    </div>

                    <div className="group relative text-left">
                      <label htmlFor="addressDetail" className="text-[10px] font-black uppercase tracking-[0.1em] text-zinc-400 mb-2 block ml-1">Landmark / House No</label>
                      <input
                        id="addressDetail"
                        required
                        value={addressDetail}
                        placeholder="House no, Street, Landmark"
                        onChange={(event) => setAddressDetail(event.target.value)}
                        className="w-full rounded-2xl border border-zinc-800 bg-zinc-900 px-6 py-4 text-sm font-bold text-white outline-none transition-all placeholder:text-zinc-500 focus:border-white"
                      />
                    </div>
                  </div>
                </div>
              )}

              {/* ALPHA CARD MEMBERSHIP VERIFICATION */}
              <div className="space-y-4 pt-4 border-t border-zinc-800 text-left">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <p className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400 ml-1">Alpha Card / VIP Membership Benefits</p>
                  {cardValidated && (
                    <span className="inline-flex self-start sm:self-auto rounded-full bg-white text-black px-3 py-1 text-[9px] font-black uppercase tracking-widest animate-pulse shadow-md">
                      🎉 Active: {appliedCardType}
                    </span>
                  )}
                </div>
                <div className="rounded-2xl border border-zinc-800 bg-zinc-900 p-5">
                  <label className="flex items-start gap-3 cursor-pointer select-none">
                    <input
                      type="checkbox"
                      checked={hasMembershipCard}
                      onChange={(e) => {
                        setHasMembershipCard(e.target.checked);
                        if (!e.target.checked) {
                          setCardValidated(false);
                          setCardError("");
                          setAppliedCardType(null);
                        } else {
                          if (cardNumber) {
                            handleValidateCard();
                          }
                        }
                      }}
                      className="h-5 w-5 rounded border-zinc-700 text-black bg-zinc-800 focus:ring-white cursor-pointer mt-0.5"
                    />
                    <span className="text-xs font-bold text-zinc-300">Do you have an Alpha Privilege Card?</span>
                  </label>

                  {hasMembershipCard && (
                    <div className="mt-4 space-y-3 animate-in fade-in duration-300">
                      <div className="flex flex-col sm:flex-row gap-2">
                        <input
                          id="cardNumber"
                          aria-label="Alpha Card Number"
                          type="text"
                          value={cardNumber}
                          onChange={(e) => {
                            setCardNumber(e.target.value);
                            setCardValidated(false);
                          }}
                          placeholder="Enter Alpha Card Number (e.g. ALP-1234-567890)"
                          className="w-full sm:flex-1 rounded-xl border border-zinc-700 bg-zinc-800 px-4 py-2.5 text-xs font-bold text-white outline-none transition-all placeholder:text-zinc-500 focus:border-white"
                        />
                        <button
                          type="button"
                          onClick={handleValidateCard}
                          className="rounded-xl bg-white px-5 py-2.5 text-xs font-black text-black hover:bg-zinc-200 transition-all cursor-pointer shadow-md"
                        >
                          Verify Card
                        </button>
                      </div>

                      {cardError && (
                        <p className="text-[10px] font-bold text-rose-400">{cardError}</p>
                      )}

                      {cardValidated && (
                        <div className="rounded-xl bg-zinc-800 border border-zinc-700 p-3.5 text-left text-white">
                          <p className="text-xs font-black text-white">
                            ✓ {appliedCardType} VIP Verified!
                          </p>
                          <div className="text-[10px] font-bold text-zinc-400 mt-1 leading-relaxed space-y-1.5">
                            <div>
                              <span>🎁 <strong>VIP Benefits Applied:</strong> Special complimentary drops included!</span>
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </div>
              </div>

              <div className="space-y-4 pt-4 border-t border-zinc-800">
                <p className="text-[10px] font-black uppercase tracking-[0.2em] text-zinc-400 ml-1">Select Payment Method</p>
                <div className="grid gap-4 sm:grid-cols-2">
                  <button
                    type="button"
                    onClick={() => setPaymentMethod("ONLINE")}
                    className={`flex items-center gap-4 p-5 rounded-2xl border transition-all cursor-pointer ${paymentMethod === "ONLINE"
                      ? "border-white bg-zinc-900 shadow-xl"
                      : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                      }`}
                  >
                    <div className={`h-10 w-10 rounded-xl flex items-center justify-center text-xl ${paymentMethod === "ONLINE" ? "bg-white text-black" : "bg-zinc-800 text-zinc-400"}`}>
                      💳
                    </div>
                    <div className="text-left">
                      <p className="text-[10px] font-black uppercase tracking-widest text-white leading-tight">Online Payment</p>
                      <p className="text-[9px] font-bold text-zinc-400 mt-0.5">Card, UPI, Netbanking</p>
                    </div>
                    {paymentMethod === "ONLINE" && <div className="ml-auto text-white text-xl font-black">✓</div>}
                  </button>

                  <button
                    type="button"
                    onClick={() => setPaymentMethod("COD")}
                    className={`flex items-center gap-4 p-5 rounded-2xl border transition-all cursor-pointer ${paymentMethod === "COD"
                      ? "border-white bg-zinc-900 shadow-xl"
                      : "border-zinc-800 bg-zinc-900/50 hover:border-zinc-700"
                      }`}
                  >
                    <div className={`h-10 w-10 rounded-xl flex items-center justify-center text-xl ${paymentMethod === "COD" ? "bg-white text-black" : "bg-zinc-800 text-zinc-400"}`}>
                      📦
                    </div>
                    <div className="text-left">
                      <p className="text-[10px] font-black uppercase tracking-widest text-white leading-tight">Cash on Delivery</p>
                      <p className="text-[9px] font-bold text-zinc-400 mt-0.5">Pay upon package arrival</p>
                    </div>
                    {paymentMethod === "COD" && <div className="ml-auto text-white text-xl font-black">✓</div>}
                  </button>
                </div>
              </div>

              {message ? (
                <div className="flex items-center gap-3 rounded-2xl bg-rose-950/60 p-4 border border-rose-800/80">
                  <span className="text-xl">⚠️</span>
                  <p className="text-xs font-bold text-rose-400 leading-snug">{message}</p>
                </div>
              ) : null}

              <button
                type="submit"
                disabled={saving || orderPlacedRef.current || inStockBaseCart.length === 0}
                className={`flex h-16 w-full items-center justify-center rounded-2xl px-6 text-xs sm:text-sm font-black uppercase tracking-widest shadow-xl transition-all active:scale-95 disabled:opacity-50 disabled:scale-100 cursor-pointer ${saving || inStockBaseCart.length > 0
                  ? isNativeApp
                    ? "bg-emerald-600 text-white hover:bg-emerald-500 shadow-emerald-600/30"
                    : "bg-white text-black hover:bg-zinc-200 shadow-white/10"
                  : "bg-zinc-800 text-zinc-500 cursor-not-allowed"
                  }`}
              >
                {saving
                  ? "Processing..."
                  : inStockBaseCart.length === 0
                    ? "Out of Stock 🛑"
                    : paymentMethod === "ONLINE"
                      ? "Continue to Secure Payment 💳"
                      : "Confirm COD Order 🚀"}
              </button>

              <p className="text-center text-[10px] font-bold text-zinc-500 uppercase tracking-widest">Instant Order Tracking & Confirmation</p>
            </form>
          </div>

          {/* Sidebar Area */}
          <aside className="space-y-6">
            {/* Real Dynamic Delivery Estimation Widget (Zero Hardcoded Data) */}
            <DeliveryEstimateWidget
              productId={isBuyNow ? buyNowItem?.id : (inStockBaseCart[0]?.id || cart[0]?.id)}
              sellerId={isBuyNow ? buyNowItem?.seller_id : (inStockBaseCart[0]?.seller_id || cart[0]?.seller_id)}
            />

            <div className="rounded-[2.5rem] bg-zinc-950 p-8 text-white border border-zinc-800 shadow-2xl">
              <h3 className="text-xs font-black uppercase tracking-[0.2em] text-white mb-6">Order Summary</h3>
              <div className="space-y-4 max-h-60 no-scrollbar overflow-y-auto pr-2">
                {cart.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-sm">
                    <span className="font-bold text-zinc-200 line-clamp-1 flex-1 pr-4">{item.name} <span className="text-zinc-500 px-2 italic font-medium">x{item.quantity}</span></span>
                    <span className="font-black text-white">
                      {item.price === 0 ? (
                        <span className="text-white font-extrabold uppercase tracking-wider text-[10px]">FREE</span>
                      ) : (
                        `₹${item.price * item.quantity}`
                      )}
                    </span>
                  </div>
                ))}
                {outOfStockItems.map((item) => (
                  <div key={item.id} className="flex items-center justify-between text-sm opacity-50">
                    <span className="font-bold text-zinc-300 line-clamp-1 flex-1 pr-4 line-through decoration-rose-500">{item.name}</span>
                    <span className="text-[10px] font-black uppercase tracking-widest text-rose-400">
                      Out of Stock
                    </span>
                  </div>
                ))}
              </div>

              {/* New User 1st Order Auto-Discount Status */}
              {!firstOrderLoading && firstOrderConfig.isActive && firstOrderConfig.discountAmount > 0 && (
                <div className="mt-5">
                  {discountResolution.firstOrderApplied ? (
                    <div
                      className={`flex items-center justify-between gap-2.5 rounded-2xl border p-3 ${isNativeApp
                        ? "border-[#1A63F5]/65 bg-gradient-to-r from-[#EFF8FF] via-white to-[#E0F2FE]"
                        : "border-emerald-500/40 bg-emerald-950/40"
                        }`}
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          data-photo-overlay="true"
                          className={`flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-white ${isNativeApp ? "bg-gradient-to-br from-[#2563EB] to-[#1A63F5]" : "bg-emerald-600"
                            }`}
                        >
                          <Gift size={14} />
                        </span>
                        <div className="min-w-0">
                          <p className={`text-[11px] font-black flex items-center gap-1 ${isNativeApp ? "text-[#14120F]" : "text-emerald-300"}`}>
                            <CheckCircle2 size={12} className="shrink-0" />
                            <span>1st Order Offer Applied!</span>
                          </p>
                          <p className={`text-[10px] font-semibold truncate ${isNativeApp ? "text-[#475569]" : "text-zinc-400"}`}>
                            Saving ₹{discountResolution.firstOrderDiscount} ({firstOrderConfig.code})
                          </p>
                        </div>
                      </div>
                      <span
                        className={`shrink-0 rounded-lg border px-2 py-0.5 font-mono text-[10px] font-black ${isNativeApp
                          ? "border-[#1A63F5]/60 bg-[#FFFFFF] text-[#1D4ED8]"
                          : "border-emerald-500/40 bg-emerald-500/15 text-emerald-300"
                          }`}
                      >
                        -₹{discountResolution.firstOrderDiscount}
                      </span>
                    </div>
                  ) : isFirstOrderEligible && discountResolution.amountNeededForFirstOrder > 0 ? (
                    <div
                      className={`rounded-2xl border p-3 text-[11px] font-bold flex items-center gap-2 ${isNativeApp
                        ? "border-[#1A63F5]/55 bg-[#F0F9FF] text-[#14120F]"
                        : "border-amber-400/30 bg-amber-500/10 text-amber-300"
                        }`}
                    >
                      <Gift size={14} className="shrink-0" />
                      <span>
                        Add ₹{discountResolution.amountNeededForFirstOrder} more to unlock Flat ₹{firstOrderConfig.discountAmount} OFF on your 1st order!
                      </span>
                    </div>
                  ) : firstOrderAlreadyUsed && phone.replace(/\D/g, "").length >= 10 ? (
                    <div className="rounded-xl border border-zinc-800 bg-zinc-900/60 px-3 py-2 text-[10px] font-semibold text-zinc-400 flex items-center gap-1.5">
                      <Info size={12} className="shrink-0 text-zinc-500" />
                      <span>1st Order ₹{firstOrderConfig.discountAmount} OFF is only valid on a customer&apos;s first order.</span>
                    </div>
                  ) : null}
                </div>
              )}

              {/* Promo / Coupon Code Section */}
              <div className="mt-6 border-t border-zinc-800/80 pt-5">
                <div className="flex items-center justify-between mb-2.5">
                  <span className="text-[11px] font-black uppercase tracking-wider text-zinc-300 flex items-center gap-1.5">
                    <Tag className="w-3.5 h-3.5 text-emerald-400" />
                    <span>Have a Promo / Friend Referral Code?</span>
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
                  <div className="space-y-2.5">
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
                        className="flex-1 rounded-xl bg-zinc-900 border border-zinc-700 px-3.5 py-2.5 text-xs font-mono font-bold text-white placeholder-zinc-500 uppercase outline-none focus:border-white transition-colors"
                      />
                      <button
                        type="button"
                        disabled={!couponInput.trim() || isValidatingCoupon}
                        onClick={() => applyCouponCode(couponInput)}
                        className={`px-5 py-2.5 rounded-xl font-black text-xs uppercase tracking-wider disabled:opacity-40 transition-all cursor-pointer shadow-md ${isNativeApp
                          ? "bg-emerald-600 text-white hover:bg-emerald-500 shadow-emerald-600/30"
                          : "bg-white text-black hover:bg-zinc-200 shadow-white/10"
                          }`}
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

                    {/* Quick Select Chips for Available Coupons */}
                    {availableCoupons.length > 0 && (
                      <div className="pt-1">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="text-[9px] font-bold text-zinc-500 uppercase tracking-widest mr-1">Available:</span>
                          {availableCoupons.slice(0, 4).map((c) => (
                            <button
                              key={c.code}
                              type="button"
                              onClick={() => applyCouponCode(c.code)}
                              className="text-[10px] font-mono font-black uppercase px-2.5 py-1 rounded-lg bg-zinc-900 border border-zinc-700/80 hover:border-emerald-500 text-emerald-400 hover:text-emerald-300 transition-all cursor-pointer flex items-center gap-1"
                            >
                              <span>{c.code}</span>
                              <span className="text-[9px] text-zinc-400 font-sans">({c.discount})</span>
                            </button>
                          ))}
                        </div>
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

              <div className="mt-6 border-t border-zinc-800 pt-6 space-y-3">
                <div className="flex items-center justify-between text-zinc-400">
                  <span className="text-[11px] font-bold uppercase tracking-widest">Subtotal</span>
                  <span className={`font-bold ${totalDiscount > 0 ? 'line-through text-zinc-500' : 'text-white'}`}>₹{totalValue}</span>
                </div>
                {offerApplied && cartOffer && (
                  <div className="flex items-center justify-between text-white">
                    <span className="text-[11px] font-bold uppercase tracking-widest">🎉 {cartOffer.percentage}% Off</span>
                    <span className="font-bold">-₹{discountAmount}</span>
                  </div>
                )}
                {discountResolution.firstOrderApplied && discountResolution.firstOrderDiscount > 0 && (
                  <div className="flex items-center justify-between text-emerald-400">
                    <span className="text-[11px] font-bold uppercase tracking-widest flex items-center gap-1">
                      🎁 1st Order ({firstOrderConfig.code})
                    </span>
                    <span className="font-bold">-₹{discountResolution.firstOrderDiscount}</span>
                  </div>
                )}
                {appliedCoupon && discountResolution.effectiveCouponDiscount > 0 && (
                  <div className="flex items-center justify-between text-emerald-400">
                    <span className="text-[11px] font-bold uppercase tracking-widest flex items-center gap-1">
                      {appliedCoupon.isReferralCoupon ? "🤝 Friend Coupon" : "🏷️ Coupon"} ({appliedCoupon.code})
                    </span>
                    <span className="font-bold">-₹{discountResolution.effectiveCouponDiscount}</span>
                  </div>
                )}
                {walletRedemption.walletCashUsed > 0 && (
                  <div className="flex items-center justify-between text-[#1A63F5]">
                    <span className="text-[11px] font-bold uppercase tracking-widest flex items-center gap-1">
                      💳 ZebAlpha Wallet Cash
                    </span>
                    <span className="font-bold">-₹{walletRedemption.walletCashUsed}</span>
                  </div>
                )}
                {walletRedemption.alphaCoinsDiscountRupees > 0 && (
                  <div className="flex items-center justify-between text-[#15803D]">
                    <span className="text-[11px] font-bold uppercase tracking-widest flex items-center gap-1">
                      🪙 Alpha Coins ({walletRedemption.alphaCoinsUsed} Coins)
                    </span>
                    <span className="font-bold">-₹{walletRedemption.alphaCoinsDiscountRupees}</span>
                  </div>
                )}
                <div className="flex items-center justify-between text-zinc-400">
                  <span className="text-[11px] font-bold uppercase tracking-widest">Delivery Fee</span>
                  <span className="font-bold text-white">{deliveryCost === 0 ? "FREE" : `₹${deliveryCost}`}</span>
                </div>
                {billingSettings.packagingFee > 0 && (
                  <div className="flex items-center justify-between text-zinc-400">
                    <span className="text-[11px] font-bold uppercase tracking-widest">Handling Fee</span>
                    <span className="font-bold text-white">₹{billingSettings.packagingFee}</span>
                  </div>
                )}
                {billingSettings.tax > 0 && (
                  <div className="flex items-center justify-between text-zinc-400">
                    <span className="text-[11px] font-bold uppercase tracking-widest">Tax</span>
                    <span className="font-bold text-white">₹{billingSettings.tax}</span>
                  </div>
                )}
                <div className="flex items-center justify-between pt-3 border-t border-zinc-800">
                  <span className="text-xs font-bold text-zinc-400 uppercase tracking-widest">Total Pay</span>
                  <span className="text-2xl font-black text-white">₹{grandTotal}</span>
                </div>
                {deliveryCost === 0 && totalValue > 0 && (
                  <div className="mt-4 flex items-center gap-2 rounded-xl bg-zinc-900 border border-zinc-800 p-3">
                    <span className="text-lg">🚚</span>
                    <p className="text-[11px] font-bold text-zinc-300">Yay! You've unlocked free delivery.</p>
                  </div>
                )}
              </div>
            </div>

            <div className="rounded-[2rem] bg-zinc-950 p-8 border border-zinc-800 text-white shadow-xl">
              <h3 className="text-xs font-black uppercase tracking-widest text-zinc-400">How it works?</h3>
              <p className="mt-3 text-sm font-bold text-zinc-300 leading-relaxed">
                1. Provide your address and contact details.<br />
                2. Choose between **Online Payment** or **COD**.<br />
                3. {paymentMethod === "ONLINE" ? "Pay instantly with Razorpay." : "Confirm your order instantly."}<br />
                4. Get real-time updates on your delivery!
              </p>
              <div className="mt-6 pt-4 border-t border-zinc-800 flex items-center justify-center text-[10px] font-black uppercase tracking-wider text-zinc-500 flex-wrap gap-3">
                <Link href="/terms-and-conditions" target="_blank" className="hover:text-white">Terms & Conditions 📄</Link>
                <span>•</span>
                <Link href="/privacy-policy" target="_blank" className="hover:text-white">Privacy Policy 🔒</Link>
                <span>•</span>
                <Link href="/cancellation-and-refund-policy" target="_blank" className="hover:text-white">Refund Policy 🔄</Link>
              </div>
            </div>
          </aside>
        </div>
      </section>
    </main>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={
      <main className="flex min-h-screen items-center justify-center bg-black text-white">
        <div className="h-10 w-10 animate-spin rounded-full border-4 border-white border-t-transparent" />
      </main>
    }>
      <CheckoutContent />
    </Suspense>
  );
}


