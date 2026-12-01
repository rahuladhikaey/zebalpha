"use client";

import React, { useState, useRef, useMemo, useEffect, useCallback } from "react";
import Link from "next/link";
import { Header } from "@/components/Header";
import { Footer } from "@/components/Footer";
import { useAuth } from "@/context/AuthContext";
import { supabase } from "@/lib/supabaseClient";
import {
  GarmentMockupPreview,
  GARMENT_COLORS,
  GarmentType,
  GarmentColorOption,
  PlacementPosition,
  PrintTransform,
} from "@/components/customize/GarmentMockupPreview";
import {
  DEFAULT_APPAREL_BASES,
  PresetDesign,
  ApparelBaseConfig,
} from "@/lib/customDesignPresets";
import { IMAGE_VARIANTS } from "@/services/imageOptimizationService";
import {
  Upload,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  X,
  Palette,
  Shirt,
  AlertCircle,
  Phone,
  User,
  Mail,
  Clock,
  ShieldCheck,
  MapPin,
  Home,
  Briefcase,
  Lock,
  CreditCard,
  Sparkles,
  Check,
  Package,
  Loader2,
  Ban,
} from "lucide-react";

const MIN_PREPAID_ADVANCE = 79;

const INDIAN_STATES = [
  "West Bengal",
  "Andhra Pradesh",
  "Arunachal Pradesh",
  "Assam",
  "Bihar",
  "Chhattisgarh",
  "Delhi",
  "Goa",
  "Gujarat",
  "Haryana",
  "Himachal Pradesh",
  "Jammu & Kashmir",
  "Jharkhand",
  "Karnataka",
  "Kerala",
  "Madhya Pradesh",
  "Maharashtra",
  "Manipur",
  "Meghalaya",
  "Mizoram",
  "Nagaland",
  "Odisha",
  "Punjab",
  "Rajasthan",
  "Sikkim",
  "Tamil Nadu",
  "Telangana",
  "Tripura",
  "Uttar Pradesh",
  "Uttarakhand",
  "Chandigarh",
  "Puducherry",
];

type PaymentPlan = "ADVANCE_79" | "FULL_PREPAID";

interface ConfirmedCustomOrder {
  orderId: string;
  orderNumber: string;
  paidAmount: number;
  balanceDue: number;
  totalAmount: number;
  paymentPlan: PaymentPlan;
  razorpayPaymentId: string;
  artworkUrl: string;
  savedToOrders: boolean;
}

export default function CustomizePage() {
  const { user } = useAuth();

  // Mode selection: 'upload' (customer file) | 'vault' (admin presets)
  const [designMode, setDesignMode] = useState<"upload" | "vault">("vault");

  // Dynamic Catalog Configs (Admin Controlled)
  const [apparelBases, setApparelBases] = useState<ApparelBaseConfig[]>(DEFAULT_APPAREL_BASES);
  const [selectedBase, setSelectedBase] = useState<ApparelBaseConfig>(DEFAULT_APPAREL_BASES[0]);
  const [presetVault, setPresetVault] = useState<PresetDesign[]>([]);

  // Garment base settings
  const [selectedGarment, setSelectedGarment] = useState<GarmentType>("oversized_tee");
  const [selectedColor, setSelectedColor] = useState<GarmentColorOption>(GARMENT_COLORS[0]);
  const [selectedPlacement, setSelectedPlacement] = useState<PlacementPosition>("front_chest");
  const [removeBackground, setRemoveBackground] = useState<boolean>(false);
  const [cutoutBlob, setCutoutBlob] = useState<Blob | null>(null);
  const [printTransform, setPrintTransform] = useState<PrintTransform>({
    scale: 1,
    offsetX: 0,
    offsetY: 0,
  });
  const [selectedSize, setSelectedSize] = useState<string>("L");
  const [quantity, setQuantity] = useState<number>(1);

  // Vault preset selection
  const [selectedCategory, setSelectedCategory] = useState<string>("all");
  const [activePreset, setActivePreset] = useState<PresetDesign | null>(null);
  const [linkedFromHomepage, setLinkedFromHomepage] = useState<boolean>(false);

  // Custom upload state
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
  const [uploadedPreviewUrl, setUploadedPreviewUrl] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Flipkart-style Contact & Full Delivery Address state
  const [customerName, setCustomerName] = useState("");
  const [whatsappPhone, setWhatsappPhone] = useState("");
  const [customerEmail, setCustomerEmail] = useState("");
  const [pincode, setPincode] = useState("");
  const [city, setCity] = useState("");
  const [stateName, setStateName] = useState("");
  const [houseLine, setHouseLine] = useState("");
  const [areaStreet, setAreaStreet] = useState("");
  const [landmark, setLandmark] = useState("");
  const [addressType, setAddressType] = useState<"Home" | "Work">("Home");
  const [notes, setNotes] = useState("");
  const [savedAddrLoaded, setSavedAddrLoaded] = useState(false);
  const [pincodeStatus, setPincodeStatus] = useState<string | null>(null);
  const [lookingUpPin, setLookingUpPin] = useState(false);

  // Checkout & Razorpay Payment state (NO 0-Advance COD; Mandatory ₹79 Prepaid)
  const [paymentPlan, setPaymentPlan] = useState<PaymentPlan>("ADVANCE_79");
  const [studioStep, setStudioStep] = useState<"design" | "checkout" | "confirmed">("design");
  const [isPaying, setIsPaying] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [confirmedOrder, setConfirmedOrder] = useState<ConfirmedCustomOrder | null>(null);

  const formRef = useRef<HTMLDivElement>(null);

  const loadRazorpaySdk = useCallback((): Promise<boolean> => {
    return new Promise((resolve) => {
      if (typeof window === "undefined") {
        resolve(false);
        return;
      }
      if ((window as any).Razorpay) {
        resolve(true);
        return;
      }
      let script = document.querySelector(
        'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
      ) as HTMLScriptElement | null;
      if (!script) {
        script = document.createElement("script");
        script.src = "https://checkout.razorpay.com/v1/checkout.js";
        script.async = true;
        document.body.appendChild(script);
      }
      script.onload = () => resolve(Boolean((window as any).Razorpay));
      script.onerror = () => resolve(false);
      window.setTimeout(() => resolve(Boolean((window as any).Razorpay)), 6000);
    });
  }, []);

  // Preload Razorpay SDK in background so checkout opens instantly
  useEffect(() => {
    void loadRazorpaySdk();
  }, [loadRazorpaySdk]);

  // Auto-fill signed-in customer profile & saved default address (Flipkart-style)
  useEffect(() => {
    if (!user) return;
    if (!customerName && user.user_metadata?.full_name) {
      setCustomerName(String(user.user_metadata.full_name));
    }
    if (!customerEmail && user.email) {
      setCustomerEmail(String(user.email));
    }
    let active = true;
    (async () => {
      try {
        const { data } = await supabase
          .from("user_addresses")
          .select("*")
          .eq("user_id", user.id)
          .order("is_default", { ascending: false })
          .order("created_at", { ascending: false })
          .limit(1);
        if (!active || !data || data.length === 0) return;
        const addr = data[0];
        if (addr.name) setCustomerName((prev) => prev || String(addr.name));
        if (addr.phone) setWhatsappPhone((prev) => prev || String(addr.phone).replace(/[^0-9]/g, "").slice(-10));
        if (addr.pincode) setPincode((prev) => prev || String(addr.pincode).replace(/[^0-9]/g, "").slice(0, 6));
        if (addr.city) setCity((prev) => prev || String(addr.city));
        if (addr.state) setStateName((prev) => prev || String(addr.state));
        if (addr.address_line1 || addr.address_line) {
          setHouseLine((prev) => prev || String(addr.address_line1 || addr.address_line || ""));
        }
        if (addr.address_line2) {
          setAreaStreet((prev) => prev || String(addr.address_line2));
        }
        if (addr.landmark) setLandmark((prev) => prev || String(addr.landmark));
        setSavedAddrLoaded(true);
      } catch {
        // Silent fallback
      }
    })();
    return () => {
      active = false;
    };
  }, [user]);

  // Flipkart-style Indian 6-digit Pincode auto-fill for City & State
  useEffect(() => {
    const cleanPin = pincode.replace(/[^0-9]/g, "");
    if (cleanPin.length !== 6) {
      setPincodeStatus(null);
      return;
    }
    let active = true;
    setLookingUpPin(true);
    fetch(`https://api.postalpincode.in/pincode/${cleanPin}`)
      .then((r) => r.json())
      .then((json) => {
        if (!active) return;
        const po = Array.isArray(json) && json[0]?.Status === "Success" ? json[0]?.PostOffice?.[0] : null;
        if (po) {
          const detectedCity = po.District || po.Block || po.Name || "";
          const detectedState = po.State || "";
          if (detectedCity) setCity(detectedCity);
          if (detectedState) setStateName(detectedState);
          setPincodeStatus(`Detected: ${detectedCity}, ${detectedState}`);
        } else {
          setPincodeStatus(null);
        }
      })
      .catch(() => {
        if (active) setPincodeStatus(null);
      })
      .finally(() => {
        if (active) setLookingUpPin(false);
      });
    return () => {
      active = false;
    };
  }, [pincode]);

  const handleSelectApparelBase = (base: ApparelBaseConfig) => {
    setSelectedGarment(base.id);
    setSelectedBase(base);
    if (base.availableSizes && base.availableSizes.length > 0) {
      if (!base.availableSizes.includes(selectedSize)) {
        setSelectedSize(base.availableSizes.includes("L") ? "L" : base.availableSizes[0]);
      }
    }
  };

  const applyPresetDefaults = (preset: PresetDesign, availableBases: ApparelBaseConfig[]) => {
    setActivePreset(preset);
    setDesignMode("vault");
    setSelectedCategory("all");
    setPrintTransform({ scale: 1, offsetX: 0, offsetY: 0 });

    if (preset.recommendedGarmentColor) {
      const targetColor = preset.recommendedGarmentColor.trim().toLowerCase();
      const matchedColor = GARMENT_COLORS.find(
        (c) =>
          c.name.toLowerCase() === targetColor ||
          c.name.toLowerCase().includes(targetColor) ||
          targetColor.includes(c.name.toLowerCase())
      );
      if (matchedColor) setSelectedColor(matchedColor);
    }

    const rawPlacement = String(preset.placement || "").toLowerCase();
    if (rawPlacement === "back_large" || rawPlacement === "back") {
      setSelectedPlacement("back");
    } else if (rawPlacement === "pocket_left" || rawPlacement === "pocket") {
      setSelectedPlacement("pocket");
    } else if (rawPlacement === "full_front") {
      setSelectedPlacement("full_front");
    } else if (rawPlacement === "front_chest") {
      setSelectedPlacement("front_chest");
    }

    const hintText = `${preset.title || ""} ${preset.category || ""}`.toLowerCase();
    if (hintText.includes("tote") || hintText.includes("bag")) {
      const toteBase = availableBases.find((b) => b.id === "tote_bag" || b.name.toLowerCase().includes("tote"));
      if (toteBase) {
        setSelectedBase(toteBase);
        setSelectedGarment(toteBase.id as GarmentType);
        if (toteBase.availableSizes?.length) setSelectedSize(toteBase.availableSizes[0]);
      }
    } else if (hintText.includes("hoodie") || hintText.includes("fleece")) {
      const hoodieBase = availableBases.find((b) => b.id === "hoodie" || b.name.toLowerCase().includes("hoodie"));
      if (hoodieBase) {
        setSelectedBase(hoodieBase);
        setSelectedGarment(hoodieBase.id as GarmentType);
        if (hoodieBase.availableSizes?.length) {
          setSelectedSize(hoodieBase.availableSizes.includes("L") ? "L" : hoodieBase.availableSizes[0]);
        }
      }
    }
  };

  // Load Admin configurations & honor ?design=<id> deep-link
  useEffect(() => {
    const searchParams =
      typeof window !== "undefined" ? new URLSearchParams(window.location.search) : null;
    const requestedDesignId = (
      searchParams?.get("design") ||
      searchParams?.get("preset") ||
      searchParams?.get("template") ||
      ""
    ).trim();

    fetch("/api/custom-design/config")
      .then((res) => res.json())
      .then((json) => {
        if (json.success && json.data) {
          let loadedBases = DEFAULT_APPAREL_BASES;
          if (Array.isArray(json.data.apparelBases) && json.data.apparelBases.length > 0) {
            loadedBases = json.data.apparelBases;
            setApparelBases(loadedBases);
            setSelectedBase(loadedBases[0]);
            setSelectedGarment(loadedBases[0].id);
          }

          if (Array.isArray(json.data.presets) && json.data.presets.length > 0) {
            const loadedPresets: PresetDesign[] = json.data.presets;
            setPresetVault(loadedPresets);

            if (requestedDesignId) {
              const matched = loadedPresets.find(
                (p) =>
                  String(p.id).toLowerCase() === requestedDesignId.toLowerCase() ||
                  encodeURIComponent(String(p.id)).toLowerCase() === requestedDesignId.toLowerCase()
              );
              if (matched) {
                applyPresetDefaults(matched, loadedBases);
                setLinkedFromHomepage(true);
                return;
              }
            }

            setActivePreset(loadedPresets[0]);
            setDesignMode("vault");
          } else {
            setPresetVault([]);
            setActivePreset(null);
            setDesignMode("upload");
          }
        }
      })
      .catch((err) => {
        console.warn("Notice loading studio config, using local defaults:", err);
      });
  }, []);

  const dynamicCategories = useMemo(() => {
    const catMap = new Map<string, string>([
      ["all", "All Artworks"],
      ["genz", "⚡ Gen-Z & Cyberpunk"],
      ["anime", "🎌 Anime & Manga"],
      ["bengali", "🎨 Bengali Folk"],
      ["streetwear", "🔥 Streetwear"],
      ["minimal", "✦ Minimalist"],
    ]);
    presetVault.forEach((p) => {
      if (p.category && !catMap.has(p.category)) {
        catMap.set(p.category, p.category.charAt(0).toUpperCase() + p.category.slice(1));
      }
    });
    return Array.from(catMap.entries()).map(([id, label]) => ({ id, label }));
  }, [presetVault]);

  const filteredPresets = useMemo(() => {
    if (selectedCategory === "all") return presetVault;
    return presetVault.filter((d) => d.category === selectedCategory);
  }, [selectedCategory, presetVault]);

  useEffect(() => {
    if (filteredPresets.length > 0 && !filteredPresets.some((p) => p.id === activePreset?.id)) {
      setActivePreset(filteredPresets[0]);
    }
  }, [filteredPresets, activePreset]);

  // Real-time Pricing Calculations
  const unitPrice = selectedBase?.basePrice || 599;
  const estimatedTotal = unitPrice * quantity;
  const payableNow =
    paymentPlan === "FULL_PREPAID"
      ? estimatedTotal
      : Math.min(MIN_PREPAID_ADVANCE, estimatedTotal);
  const balanceOnDelivery = Math.max(0, estimatedTotal - payableNow);

  const currentAvailableSizes = useMemo(() => {
    if (selectedBase?.availableSizes && selectedBase.availableSizes.length > 0) {
      return selectedBase.availableSizes;
    }
    return ["S", "M", "L", "XL", "XXL"];
  }, [selectedBase]);

  useEffect(() => {
    if (currentAvailableSizes.length > 0 && !currentAvailableSizes.includes(selectedSize)) {
      setSelectedSize(currentAvailableSizes[0]);
    }
  }, [currentAvailableSizes, selectedSize]);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 25 * 1024 * 1024) {
      setErrorMsg("File size must be under 25MB.");
      return;
    }
    setErrorMsg(null);
    setUploadedFile(file);
    const reader = new FileReader();
    reader.onload = () => setUploadedPreviewUrl(reader.result as string);
    reader.readAsDataURL(file);
  };

  const activeArtworkUrl =
    designMode === "upload" ? uploadedPreviewUrl : activePreset?.imageUrl || null;

  const activeArtworkTitle =
    designMode === "upload"
      ? uploadedFile?.name || "Uploaded Artwork"
      : activePreset?.title || "Preset Artwork";

  const validateAndOpenCheckout = (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (designMode === "upload" && !uploadedFile) {
      setErrorMsg("Please upload your artwork image in Step 1 before continuing.");
      return;
    }
    if (!customerName.trim()) {
      setErrorMsg("Please enter your Full Name.");
      return;
    }
    const cleanPhone = whatsappPhone.replace(/[^0-9]/g, "");
    if (cleanPhone.length < 10) {
      setErrorMsg("Please enter a valid 10-digit Mobile / WhatsApp number.");
      return;
    }
    const cleanPin = pincode.replace(/[^0-9]/g, "");
    if (cleanPin.length !== 6) {
      setErrorMsg("Please enter a valid 6-digit Delivery Pincode.");
      return;
    }
    if (!city.trim() || !stateName.trim()) {
      setErrorMsg("Please enter your City and State.");
      return;
    }
    if (!houseLine.trim()) {
      setErrorMsg("Please enter your House No., Flat, or Building Name.");
      return;
    }
    if (!areaStreet.trim()) {
      setErrorMsg("Please enter your Road Name, Area, Colony, or Village.");
      return;
    }

    setStudioStep("checkout");
    if (typeof window !== "undefined") {
      window.scrollTo({ top: 0, behavior: "smooth" });
    }
  };

  const handleRazorpayPayAndConfirm = async () => {
    if (isPaying) return;
    setErrorMsg(null);
    setIsPaying(true);

    try {
      // 1. Ensure Razorpay SDK is ready
      const sdkLoaded = await loadRazorpaySdk();
      if (!sdkLoaded || !(window as any).Razorpay) {
        throw new Error("Razorpay payment window could not load. Please check your internet connection and retry.");
      }

      // 2. Create authoritative Razorpay order on server (enforces ₹79 minimum prepaid)
      const createRes = await fetch("/api/custom-design/create-razorpay-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          garmentType: selectedGarment,
          quantity,
          unitPrice,
          paymentPlan,
        }),
      });
      const orderJson = await createRes.json();
      if (!createRes.ok || !orderJson?.success || !orderJson?.orderId) {
        throw new Error(orderJson?.error || "Could not initialize Razorpay order.");
      }

      const activeKey = (orderJson.keyId || orderJson.key || process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID || "").trim();
      if (!activeKey) {
        throw new Error("Payment gateway key missing. Please contact support.");
      }

      const cleanPhone = whatsappPhone.replace(/[^0-9]/g, "").slice(-10);

      // 3. Launch Razorpay Checkout
      const rzp = new (window as any).Razorpay({
        key: activeKey,
        amount: orderJson.amount,
        currency: orderJson.currency || "INR",
        name: "ZEBALPHA CUSTOM STUDIO",
        description:
          paymentPlan === "FULL_PREPAID"
            ? `Custom ${selectedBase?.name || "Apparel"} — Full Prepaid`
            : `₹${orderJson.payableAmount} Prepaid Booking Advance (Balance ₹${orderJson.balanceOnDelivery} on Delivery)`,
        order_id: orderJson.orderId,
        prefill: {
          name: customerName.trim(),
          contact: cleanPhone,
          email: customerEmail.trim() || user?.email || undefined,
        },
        notes: {
          garment: selectedBase?.name || selectedGarment,
          color: selectedColor.name,
          size: selectedSize,
          pincode,
          payment_plan: paymentPlan,
        },
        theme: {
          color: "#1A63F5",
        },
        modal: {
          ondismiss: () => {
            setIsPaying(false);
          },
        },
        handler: async (response: any) => {
          try {
            if (!response?.razorpay_payment_id || !response?.razorpay_signature) {
              throw new Error("Payment verification incomplete from Razorpay.");
            }

            const formData = new FormData();
            formData.append("razorpay_order_id", response.razorpay_order_id || orderJson.orderId);
            formData.append("razorpay_payment_id", response.razorpay_payment_id);
            formData.append("razorpay_signature", response.razorpay_signature);
            formData.append("paymentPlan", paymentPlan);
            if (user?.id) formData.append("userId", user.id);

            // Customer & Flipkart Full Address
            formData.append("customerName", customerName.trim());
            formData.append("whatsappPhone", cleanPhone);
            formData.append("customerEmail", (customerEmail.trim() || user?.email || "").trim());
            formData.append("pincode", pincode.replace(/[^0-9]/g, "").slice(0, 6));
            formData.append("city", city.trim());
            formData.append("state", stateName.trim());
            formData.append("houseLine", houseLine.trim());
            formData.append("areaStreet", areaStreet.trim());
            formData.append("landmark", landmark.trim());
            formData.append("addressType", addressType);

            // Garment & Artwork Specs
            formData.append("garmentType", selectedGarment);
            formData.append("garmentName", selectedBase?.name || "Custom Apparel");
            formData.append("garmentGsm", selectedBase?.gsm || "");
            formData.append("unitPrice", String(orderJson.unitPrice || unitPrice));
            formData.append("totalEstimatedPrice", String(orderJson.totalAmount || estimatedTotal));
            formData.append("garmentColor", selectedColor.name);
            formData.append("garmentSize", selectedSize);
            formData.append("quantity", String(quantity));
            formData.append("placement", selectedPlacement);
            formData.append("designMode", designMode === "upload" ? "custom_upload" : "preset_vault");
            formData.append("removeBackground", removeBackground ? "true" : "false");

            const hasCustomOffset =
              printTransform.scale !== 1 || printTransform.offsetX !== 0 || printTransform.offsetY !== 0;
            const positioningSummary = hasCustomOffset
              ? `[Print Layout: Scale ${Math.round(printTransform.scale * 100)}%, X ${Math.round(printTransform.offsetX * 100)}, Y ${Math.round(printTransform.offsetY * 100)}]`
              : "";
            const combinedNotes = [notes.trim(), positioningSummary].filter(Boolean).join(" | ");
            formData.append("notes", combinedNotes);

            if (removeBackground && cutoutBlob) {
              formData.append("cutoutArtworkFile", cutoutBlob, `cutout_${Date.now()}.png`);
            }
            if (designMode === "upload" && uploadedFile) {
              formData.append("artworkFile", uploadedFile);
            } else if (designMode === "vault" && activePreset) {
              formData.append("presetTitle", activePreset.title);
              formData.append("presetImageUrl", activePreset.imageUrl);
            }

            const submitRes = await fetch("/api/custom-design/submit", {
              method: "POST",
              body: formData,
            });
            const submitJson = await submitRes.json();

            if (!submitRes.ok || !submitJson?.success) {
              throw new Error(submitJson?.message || "Payment captured, but order save failed. Please contact support with Payment ID: " + response.razorpay_payment_id);
            }

            setConfirmedOrder({
              orderId: submitJson.orderId || submitJson.orderNumber,
              orderNumber: submitJson.orderNumber || submitJson.orderToken,
              paidAmount: Number(submitJson.paidAmount ?? orderJson.payableAmount),
              balanceDue: Number(submitJson.balanceDue ?? orderJson.balanceOnDelivery),
              totalAmount: Number(submitJson.totalAmount ?? orderJson.totalAmount),
              paymentPlan,
              razorpayPaymentId: response.razorpay_payment_id,
              artworkUrl: submitJson.artworkUrl || activeArtworkUrl || "/official-logo-sm.png",
              savedToOrders: Boolean(submitJson.savedToOrders),
            });
            setStudioStep("confirmed");
            if (typeof window !== "undefined") {
              window.scrollTo({ top: 0, behavior: "smooth" });
            }
          } catch (verifyErr: any) {
            setErrorMsg(verifyErr?.message || "Failed to verify custom order payment.");
          } finally {
            setIsPaying(false);
          }
        },
      });

      rzp.on("payment.failed", (resp: any) => {
        setErrorMsg(resp?.error?.description || "Payment failed or cancelled. Please try again.");
        setIsPaying(false);
      });

      rzp.open();
    } catch (err: any) {
      console.error("Custom checkout payment error:", err);
      setErrorMsg(err?.message || "Could not start payment. Please try again.");
      setIsPaying(false);
    }
  };

  // Cohesive Royal Blue & Pure White Design Tokens (Identical crispness across Android App & Web)
  const cardSurface =
    "bg-white border-2 border-[#BFDBFE] shadow-[0_10px_28px_rgba(26,99,245,0.08)]";
  const subSurface = "bg-[#F0F7FF] border border-[#BFDBFE]";
  const inputSurface =
    "bg-white border-2 border-[#BFDBFE] text-[#0B1F3A] placeholder:text-slate-400 focus:border-[#1A63F5] focus:ring-2 focus:ring-[#1A63F5]/15 transition-all";

  const fullFormattedAddressPreview = [
    houseLine.trim(),
    areaStreet.trim(),
    landmark.trim() ? `Near ${landmark.trim()}` : "",
    [city.trim(), stateName.trim()].filter(Boolean).join(", "),
    pincode.trim() ? `- ${pincode.trim()}` : "",
  ]
    .filter(Boolean)
    .join(", ");

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW 3: CONFIRMED CUSTOM ORDER RECEIPT SCREEN
  // ═══════════════════════════════════════════════════════════════════════════
  if (studioStep === "confirmed" && confirmedOrder) {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#EFF6FF] via-white to-[#F0F9FF] text-[#0B1F3A]">
        <Header title="Order Confirmed" subtitle="CUSTOM DESIGN STUDIO" />

        <main className="mx-auto max-w-2xl px-4 py-6 pb-28 space-y-5">
          <div className="rounded-3xl bg-white border-2 border-[#93C5FD] p-6 sm:p-8 shadow-[0_16px_42px_rgba(26,99,245,0.12)] text-center space-y-4">
            <div
              data-photo-overlay="true"
              className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-gradient-to-br from-[#2563EB] to-[#1A63F5] text-white shadow-[0_10px_28px_rgba(26,99,245,0.35)]"
            >
              <CheckCircle2 className="h-9 w-9 stroke-[2.4]" />
            </div>

            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-[#DCFCE7] border border-[#86EFAC] px-3 py-1 text-[10px] font-black uppercase tracking-widest text-[#15803D]">
                <Check className="h-3 w-3 stroke-[3]" /> Payment Verified via Razorpay
              </span>
              <h1 className="mt-2.5 text-2xl sm:text-3xl font-black tracking-tight text-[#0B1F3A]">
                Custom Order Confirmed!
              </h1>
              <p className="mt-1 text-xs sm:text-sm font-medium text-slate-600">
                Order Reference{" "}
                <strong className="font-mono font-black text-[#1A63F5]">
                  #{confirmedOrder.orderNumber}
                </strong>{" "}
                has been saved to your Orders &amp; sent to our Custom Production Desk.
              </p>
            </div>

            {/* Design & Payment Receipt Summary */}
            <div className="rounded-2xl bg-[#F0F7FF] border border-[#BFDBFE] p-4 text-left space-y-3">
              <div className="flex items-center gap-3 pb-3 border-b border-[#BFDBFE]">
                <div className="h-16 w-16 rounded-xl bg-white border border-[#93C5FD] p-1 shrink-0 overflow-hidden flex items-center justify-center">
                  <img
                    src={confirmedOrder.artworkUrl}
                    alt={activeArtworkTitle}
                    className="h-full w-full object-contain"
                  />
                </div>
                <div className="min-w-0 flex-1">
                  <span className="inline-block rounded-md bg-[#DBEAFE] px-2 py-0.5 text-[9.5px] font-black uppercase text-[#1D4ED8]">
                    Custom Print Order
                  </span>
                  <p className="mt-1 text-xs sm:text-sm font-black text-[#0B1F3A] truncate">
                    {selectedBase?.name} ({selectedBase?.gsm})
                  </p>
                  <p className="text-[11px] font-semibold text-slate-600">
                    {selectedColor.name} • Size {selectedSize} • Qty {quantity} •{" "}
                    {selectedPlacement.replace(/_/g, " ").toUpperCase()}
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="rounded-xl bg-white border border-[#BFDBFE] p-2.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Paid Online Now</p>
                  <p className="text-base font-black text-[#15803D] font-mono">
                    ₹{confirmedOrder.paidAmount}
                  </p>
                </div>
                <div className="rounded-xl bg-white border border-[#BFDBFE] p-2.5">
                  <p className="text-[10px] font-bold uppercase text-slate-500">Balance on Delivery</p>
                  <p className="text-base font-black text-[#1A63F5] font-mono">
                    {confirmedOrder.balanceDue > 0 ? `₹${confirmedOrder.balanceDue}` : "₹0 (Fully Paid)"}
                  </p>
                </div>
              </div>

              <div className="space-y-1.5 text-xs pt-1">
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Razorpay Payment ID:</span>
                  <span className="font-mono font-bold text-[#0B1F3A] truncate">
                    {confirmedOrder.razorpayPaymentId}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-slate-500 font-semibold">Deliver To ({addressType}):</span>
                  <span className="font-bold text-[#0B1F3A] text-right max-w-[65%]">
                    {customerName} — {fullFormattedAddressPreview}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-[11px] font-semibold text-slate-600">
              📲 Our custom print specialist will share your final digital proof mockup on WhatsApp (
              <strong className="text-[#1A63F5]">+91 {whatsappPhone.replace(/[^0-9]/g, "").slice(-10)}</strong>) within 30 minutes.
            </p>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2">
              <Link
                href={user ? `/profile/orders` : `/login?redirect=/profile/orders`}
                data-photo-overlay="true"
                style={{ color: "#FFFFFF" }}
                className="flex items-center justify-center gap-2 rounded-2xl bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] py-3.5 px-5 text-xs font-black uppercase tracking-wider text-white shadow-[0_8px_22px_rgba(26,99,245,0.3)] active:scale-95 transition"
              >
                <Package className="h-4 w-4" />
                <span>View in My Orders</span>
              </Link>
              <button
                type="button"
                onClick={() => {
                  setConfirmedOrder(null);
                  setStudioStep("design");
                  setUploadedFile(null);
                  setUploadedPreviewUrl(null);
                  setNotes("");
                }}
                className="flex items-center justify-center gap-2 rounded-2xl border-2 border-[#1A63F5] bg-[#EFF6FF] py-3.5 px-5 text-xs font-black uppercase tracking-wider text-[#1D4ED8] hover:bg-[#DBEAFE] active:scale-95 transition cursor-pointer"
              >
                <Sparkles className="h-4 w-4" />
                <span>Create Another Design</span>
              </button>
            </div>
          </div>
        </main>
        <Footer />
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW 2: DEDICATED CUSTOM ORDER CHECKOUT & RAZORPAY PAYMENT SCREEN
  // ═══════════════════════════════════════════════════════════════════════════
  if (studioStep === "checkout") {
    return (
      <div className="min-h-screen bg-gradient-to-b from-[#EFF6FF] via-white to-[#F0F9FF] text-[#0B1F3A]">
        <Header title="Custom Checkout" subtitle="SECURE RAZORPAY PAYMENT" />

        <main className="mx-auto max-w-2xl px-4 py-5 pb-32 space-y-4">
          {/* Top Back + Progress Stepper */}
          <div className="flex items-center justify-between gap-2">
            <button
              type="button"
              onClick={() => {
                setErrorMsg(null);
                setStudioStep("design");
              }}
              className="inline-flex items-center gap-1.5 rounded-full bg-white border-2 border-[#93C5FD] px-3.5 py-1.5 text-xs font-black text-[#1D4ED8] hover:bg-[#EFF6FF] cursor-pointer active:scale-95 transition shadow-xs"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Edit Design / Address</span>
            </button>

            <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] border border-[#86EFAC] px-2.5 py-1 text-[10px] font-black text-[#15803D]">
              <Lock className="h-3 w-3" /> 100% Secure Checkout
            </span>
          </div>

          {/* 3-Step Flipkart-Style Progress Bar */}
          <div className="rounded-2xl bg-white border-2 border-[#BFDBFE] px-4 py-3 flex items-center justify-between text-[11px] font-black shadow-xs">
            <div className="flex items-center gap-1.5 text-[#15803D]">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#15803D] text-white text-[10px]">
                ✓
              </span>
              <span>Design</span>
            </div>
            <div className="h-0.5 flex-1 mx-2 bg-[#1A63F5]" />
            <div className="flex items-center gap-1.5 text-[#15803D]">
              <span className="flex h-5 w-5 items-center justify-center rounded-full bg-[#15803D] text-white text-[10px]">
                ✓
              </span>
              <span>Address</span>
            </div>
            <div className="h-0.5 flex-1 mx-2 bg-[#1A63F5]" />
            <div className="flex items-center gap-1.5 text-[#1A63F5]">
              <span
                data-photo-overlay="true"
                className="flex h-5 w-5 items-center justify-center rounded-full bg-[#1A63F5] text-white text-[10px]"
              >
                3
              </span>
              <span>Pay ₹{payableNow}</span>
            </div>
          </div>

          {/* Card 1: Custom Product Summary */}
          <div className={`rounded-3xl p-4 sm:p-5 space-y-3 ${cardSurface}`}>
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-black uppercase tracking-wider text-[#1D4ED8] flex items-center gap-1.5">
                <Shirt className="h-4 w-4" /> Custom Order Summary
              </h2>
              <span className="rounded-full bg-[#EFF6FF] border border-[#93C5FD] px-2.5 py-0.5 text-[10px] font-black text-[#1A63F5]">
                Qty: {quantity}
              </span>
            </div>

            <div className="flex items-center gap-3.5 rounded-2xl bg-[#F0F7FF] border border-[#BFDBFE] p-3">
              <div className="h-20 w-20 rounded-xl bg-white border-2 border-[#93C5FD] p-1.5 shrink-0 flex items-center justify-center overflow-hidden">
                {activeArtworkUrl ? (
                  <img
                    src={activeArtworkUrl}
                    alt={activeArtworkTitle}
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Shirt className="h-8 w-8 text-[#1A63F5]" />
                )}
              </div>
              <div className="min-w-0 flex-1 space-y-1">
                <p className="text-sm font-black text-[#0B1F3A] leading-snug">
                  {selectedBase?.name} ({selectedBase?.gsm})
                </p>
                <p className="text-xs font-bold text-[#1A63F5] truncate">
                  Artwork: {activeArtworkTitle}
                </p>
                <div className="flex flex-wrap gap-1.5 pt-0.5">
                  <span className="rounded-md bg-white border border-[#BFDBFE] px-2 py-0.5 text-[10px] font-extrabold text-[#0B1F3A]">
                    Color: {selectedColor.name}
                  </span>
                  <span className="rounded-md bg-white border border-[#BFDBFE] px-2 py-0.5 text-[10px] font-extrabold text-[#0B1F3A]">
                    Size: {selectedSize}
                  </span>
                  <span className="rounded-md bg-white border border-[#BFDBFE] px-2 py-0.5 text-[10px] font-extrabold text-[#0B1F3A]">
                    {selectedPlacement.replace(/_/g, " ").toUpperCase()}
                  </span>
                  <span className="rounded-md bg-white border border-[#BFDBFE] px-2 py-0.5 text-[10px] font-extrabold text-[#15803D]">
                    {removeBackground ? "BG Removed" : "Original BG"}
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Card 2: Flipkart-Style Delivery Address Summary */}
          <div className={`rounded-3xl p-4 sm:p-5 space-y-2 ${cardSurface}`}>
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-xs font-black uppercase tracking-wider text-[#1D4ED8] flex items-center gap-1.5">
                <MapPin className="h-4 w-4" /> Deliver To
              </h2>
              <button
                type="button"
                onClick={() => setStudioStep("design")}
                className="rounded-xl bg-[#EFF6FF] border border-[#93C5FD] px-3 py-1 text-[10px] font-black uppercase text-[#1D4ED8] hover:bg-[#DBEAFE] cursor-pointer"
              >
                Change
              </button>
            </div>
            <div className="flex items-center gap-2">
              <span className="text-sm font-black text-[#0B1F3A]">{customerName}</span>
              <span className="rounded-md bg-[#DBEAFE] px-2 py-0.5 text-[9.5px] font-black uppercase text-[#1D4ED8]">
                {addressType}
              </span>
            </div>
            <p className="text-xs font-medium text-slate-600 leading-relaxed">
              {fullFormattedAddressPreview}
            </p>
            <p className="text-xs font-bold text-[#0B1F3A]">
              Mobile / WhatsApp: <span className="text-[#1A63F5]">+91 {whatsappPhone.replace(/[^0-9]/g, "").slice(-10)}</span>
            </p>
          </div>

          {/* Card 3: Payment Option (NO COD • ₹79 Mandatory Prepaid via Razorpay) */}
          <div className={`rounded-3xl p-4 sm:p-5 space-y-3.5 ${cardSurface}`}>
            <div className="flex items-center justify-between gap-2 flex-wrap">
              <h2 className="text-xs font-black uppercase tracking-wider text-[#1D4ED8] flex items-center gap-1.5">
                <CreditCard className="h-4 w-4" /> Select Prepaid Payment Option
              </h2>
              <span className="inline-flex items-center gap-1 rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[9.5px] font-black uppercase text-rose-700">
                <Ban className="h-3 w-3" /> No Zero-Advance COD
              </span>
            </div>

            <div className="space-y-2.5">
              {/* Plan 1: ₹79 Prepaid Advance + Balance on Delivery */}
              <button
                type="button"
                onClick={() => setPaymentPlan("ADVANCE_79")}
                className={`w-full rounded-2xl border-2 p-3.5 text-left transition cursor-pointer flex items-start justify-between gap-3 ${
                  paymentPlan === "ADVANCE_79"
                    ? "border-[#1A63F5] bg-[#EFF6FF] ring-2 ring-[#93C5FD]/60 shadow-sm"
                    : "border-[#BFDBFE] bg-white hover:border-[#1A63F5]"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                      paymentPlan === "ADVANCE_79"
                        ? "border-[#1A63F5] bg-[#1A63F5] text-white"
                        : "border-[#93C5FD] bg-white"
                    }`}
                  >
                    {paymentPlan === "ADVANCE_79" && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <div>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="text-xs sm:text-sm font-black text-[#0B1F3A]">
                        Pay ₹{Math.min(MIN_PREPAID_ADVANCE, estimatedTotal)} Prepaid Advance Now
                      </span>
                      <span className="rounded-full bg-[#DCFCE7] px-2 py-0.5 text-[9px] font-black uppercase text-[#15803D]">
                        Recommended
                      </span>
                    </div>
                    <p className="mt-1 text-[11px] font-semibold text-slate-600">
                      Confirm custom print slot now with <strong>₹{Math.min(MIN_PREPAID_ADVANCE, estimatedTotal)}</strong> via Razorpay UPI/Card &amp; pay remaining{" "}
                      <strong className="text-[#0B1F3A]">
                        ₹{Math.max(0, estimatedTotal - Math.min(MIN_PREPAID_ADVANCE, estimatedTotal))}
                      </strong>{" "}
                      at doorstep delivery.
                    </p>
                  </div>
                </div>
                <span className="text-sm font-black font-mono text-[#1A63F5] shrink-0">
                  ₹{Math.min(MIN_PREPAID_ADVANCE, estimatedTotal)}
                </span>
              </button>

              {/* Plan 2: Full Prepaid */}
              <button
                type="button"
                onClick={() => setPaymentPlan("FULL_PREPAID")}
                className={`w-full rounded-2xl border-2 p-3.5 text-left transition cursor-pointer flex items-start justify-between gap-3 ${
                  paymentPlan === "FULL_PREPAID"
                    ? "border-[#1A63F5] bg-[#EFF6FF] ring-2 ring-[#93C5FD]/60 shadow-sm"
                    : "border-[#BFDBFE] bg-white hover:border-[#1A63F5]"
                }`}
              >
                <div className="flex items-start gap-2.5">
                  <span
                    className={`mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                      paymentPlan === "FULL_PREPAID"
                        ? "border-[#1A63F5] bg-[#1A63F5] text-white"
                        : "border-[#93C5FD] bg-white"
                    }`}
                  >
                    {paymentPlan === "FULL_PREPAID" && <Check className="h-3 w-3 stroke-[3]" />}
                  </span>
                  <div>
                    <span className="text-xs sm:text-sm font-black text-[#0B1F3A]">
                      Pay Full Amount Online (₹{estimatedTotal})
                    </span>
                    <p className="mt-1 text-[11px] font-semibold text-slate-600">
                      Zero balance due at delivery • Priority custom print dispatch via Razorpay.
                    </p>
                  </div>
                </div>
                <span className="text-sm font-black font-mono text-[#15803D] shrink-0">
                  ₹{estimatedTotal}
                </span>
              </button>
            </div>
          </div>

          {/* Card 4: Complete Price Breakdown */}
          <div className={`rounded-3xl p-4 sm:p-5 space-y-2.5 ${cardSurface}`}>
            <h2 className="text-xs font-black uppercase tracking-wider text-[#1D4ED8]">
              Price Breakdown
            </h2>
            <div className="space-y-2 text-xs">
              <div className="flex justify-between text-slate-600 font-semibold">
                <span>
                  Custom {selectedBase?.name} (₹{unitPrice} × {quantity})
                </span>
                <span className="font-bold text-[#0B1F3A]">₹{estimatedTotal}</span>
              </div>
              <div className="flex justify-between text-slate-600 font-semibold">
                <span>HD DTF Custom Print &amp; Proof Mockup</span>
                <span className="font-extrabold text-[#15803D]">FREE</span>
              </div>
              <div className="flex justify-between text-slate-600 font-semibold">
                <span>Pan-India Doorstep Delivery</span>
                <span className="font-extrabold text-[#15803D]">FREE</span>
              </div>
              <div className="border-t border-[#E0F2FE] pt-2.5 flex justify-between text-sm font-black text-[#0B1F3A]">
                <span>Total Order Value</span>
                <span className="font-mono">₹{estimatedTotal}</span>
              </div>
              <div className="rounded-2xl bg-[#EFF6FF] border border-[#93C5FD] p-3 space-y-1.5">
                <div className="flex justify-between text-xs sm:text-sm font-black text-[#1A63F5]">
                  <span>Pay Now via Razorpay (Prepaid)</span>
                  <span className="font-mono">₹{payableNow}</span>
                </div>
                <div className="flex justify-between text-xs font-bold text-slate-600">
                  <span>Remaining Balance on Delivery</span>
                  <span className="font-mono text-[#0B1F3A]">₹{balanceOnDelivery}</span>
                </div>
              </div>
            </div>
          </div>

          {errorMsg && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border-2 border-rose-200 flex items-center gap-2 text-rose-700 text-xs font-bold">
              <AlertCircle className="w-4 h-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}

          {/* Primary Razorpay Confirm CTA */}
          <button
            type="button"
            disabled={isPaying}
            onClick={handleRazorpayPayAndConfirm}
            data-photo-overlay="true"
            style={{ color: "#FFFFFF" }}
            className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] hover:brightness-105 active:scale-[0.98] text-white font-black uppercase tracking-wider text-xs sm:text-sm shadow-[0_12px_30px_rgba(26,99,245,0.34)] border border-[#1D4ED8] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60 transition"
          >
            {isPaying ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" />
                <span>Opening Razorpay &amp; Confirming...</span>
              </>
            ) : (
              <>
                <Lock className="h-4 w-4" />
                <span>Pay ₹{payableNow} &amp; Confirm Custom Order</span>
                <ArrowRight className="h-4 w-4" />
              </>
            )}
          </button>

          <p className="text-[10.5px] font-semibold text-center text-slate-500">
            UPI • Google Pay • PhonePe • Paytm • Cards • NetBanking — Powered by Razorpay
          </p>
        </main>
        <Footer />
      </div>
    );
  }

  // ═══════════════════════════════════════════════════════════════════════════
  // VIEW 1: MAIN ROYAL BLUE & WHITE CUSTOM DESIGN STUDIO
  // ═══════════════════════════════════════════════════════════════════════════
  return (
    <div className="min-h-screen bg-gradient-to-b from-[#EFF6FF] via-white to-[#F0F9FF] text-[#111827] selection:bg-sky-200 selection:text-[#111827]">
      <Header title="Custom Studio" subtitle="LIVE TRY-VIEW STUDIO ✦" />

      <main className="mx-auto w-full max-w-[1400px] px-4 md:px-8 py-5 sm:py-8 pb-28 sm:pb-14">
        {/* Top Navigation + Clear Prepaid Trust Pill */}
        <div className="flex items-center justify-between gap-2 mb-4 sm:mb-6 flex-wrap">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-full bg-white border-2 border-[#93C5FD] px-3 py-1.5 text-[11px] sm:text-xs font-black text-[#1D4ED8] hover:bg-[#EFF6FF] transition-colors cursor-pointer group whitespace-nowrap shrink-0 shadow-xs"
          >
            <ArrowLeft className="w-3.5 h-3.5 sm:w-4 sm:h-4 group-hover:-translate-x-0.5 transition-transform" />
            <span>Back to Store</span>
          </Link>

          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#EFF6FF] border-2 border-[#93C5FD] text-[#1D4ED8]">
              <Sparkles className="w-3 h-3 text-[#1A63F5]" />
              Print On Demand
            </span>
            <span
              data-photo-overlay="true"
              style={{ color: "#FFFFFF" }}
              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-[10px] font-black uppercase tracking-wider bg-[#1A63F5] text-white shadow-xs"
            >
              ₹79 Prepaid • No COD
            </span>
          </div>
        </div>

        {/* Studio Hero Heading */}
        <div className="mb-5 sm:mb-8">
          <h1 className="whitespace-nowrap text-[clamp(1.35rem,5.7vw,2.65rem)] font-black uppercase tracking-tight leading-tight">
            <span className="text-[#0B1F3A]">Custom </span>
            <span className="bg-gradient-to-r from-[#1D4ED8] via-[#1A63F5] to-[#0284C7] bg-clip-text text-transparent">
              Design Studio
            </span>
          </h1>
          <p className="text-xs sm:text-sm font-semibold mt-1.5 max-w-2xl leading-relaxed text-slate-600">
            Pick an artwork or upload your own — customize color, placement &amp; size live, enter delivery address, and confirm with just{" "}
            <strong className="text-[#1A63F5]">₹79 prepaid advance</strong> via Razorpay.
          </p>
        </div>

        {/* 2-Column Responsive Studio Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-8 lg:gap-10 items-start">
          {/* Left Column: Live Studio Try-View Canvas */}
          <div className="lg:col-span-5 xl:col-span-5 lg:sticky lg:top-24 space-y-3.5">
            {linkedFromHomepage && activePreset && (
              <div className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-2xl text-xs font-extrabold border-2 bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8]">
                <span className="truncate">
                  Loaded &ldquo;{activePreset.title}&rdquo; — ready to customize!
                </span>
                <button
                  type="button"
                  onClick={() => setLinkedFromHomepage(false)}
                  aria-label="Dismiss notice"
                  className="opacity-80 hover:opacity-100 cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}

            <GarmentMockupPreview
              garmentType={selectedGarment}
              garmentLabel={selectedBase?.name}
              apparelBases={apparelBases}
              onSelectApparelBase={handleSelectApparelBase}
              selectedColor={selectedColor}
              selectedSize={selectedSize}
              designImageSrc={activeArtworkUrl}
              designTitle={activeArtworkTitle}
              placement={selectedPlacement}
              removeBackground={removeBackground}
              onRemoveBackgroundChange={setRemoveBackground}
              onCutoutBlobReady={setCutoutBlob}
              printTransform={printTransform}
              onPrintTransformChange={setPrintTransform}
              isSubmitting={isPaying}
            />

            {/* Live Pricing & Spec Bar */}
            <div className={`flex items-center justify-between gap-3 p-4 rounded-2xl ${cardSurface}`}>
              <div className="min-w-0">
                <span className="text-[10px] font-black uppercase tracking-wider block text-[#1D4ED8]">
                  Selected Apparel
                </span>
                <span className="text-sm font-black truncate block text-[#0B1F3A] mt-0.5">
                  {selectedBase?.name}{" "}
                  <span className="font-mono text-[#1A63F5]">({selectedBase?.gsm})</span>
                </span>
              </div>
              <div className="text-right shrink-0">
                <span className="text-[10px] font-black uppercase tracking-wider block text-slate-500">
                  Total Price
                </span>
                <span className="text-lg font-black font-mono text-[#15803D]">
                  ₹{estimatedTotal}
                </span>
              </div>
            </div>

            {/* Quality & Production Guarantees */}
            <div className={`grid grid-cols-3 gap-2 p-3.5 rounded-2xl text-center ${cardSurface}`}>
              <div className="flex flex-col items-center">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1A63F5] mb-1.5">
                  <Shirt className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-black whitespace-nowrap text-[#0B1F3A]">100% Combed</span>
                <span className="text-[9px] font-semibold text-slate-500">Pure Cotton</span>
              </div>
              <div className="flex flex-col items-center">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#DCFCE7] text-[#15803D] mb-1.5">
                  <Clock className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-black whitespace-nowrap text-[#0B1F3A]">30-Min Proof</span>
                <span className="text-[9px] font-semibold text-slate-500">On WhatsApp</span>
              </div>
              <div className="flex flex-col items-center">
                <span className="flex h-8 w-8 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1A63F5] mb-1.5">
                  <ShieldCheck className="w-4 h-4" />
                </span>
                <span className="text-[10px] font-black whitespace-nowrap text-[#0B1F3A]">Fade-Proof</span>
                <span className="text-[9px] font-semibold text-slate-500">HD DTF Print</span>
              </div>
            </div>
          </div>

          {/* Right Column: Highlighted Step-by-Step Studio + Flipkart Address & Checkout */}
          <div className="lg:col-span-7 xl:col-span-7 space-y-5">
            {/* STEP 1: Choose Artwork */}
            <div className={`p-4 sm:p-5 rounded-3xl space-y-4 ${cardSurface}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2.5 min-w-0">
                  <span
                    data-photo-overlay="true"
                    style={{ color: "#FFFFFF" }}
                    className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1A63F5] text-white text-xs font-black shadow-xs"
                  >
                    1
                  </span>
                  <h3 className="text-xs sm:text-base font-black uppercase tracking-wider truncate text-[#0B1F3A]">
                    Choose Artwork
                  </h3>
                </div>
                <span className="text-[10px] font-black uppercase tracking-wider px-2.5 py-1 rounded-full bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE] shrink-0">
                  Vault or Upload
                </span>
              </div>

              {/* Bold Highlighted Mode Switch Tabs */}
              <div className={`grid grid-cols-2 gap-2 p-1.5 rounded-2xl ${subSurface}`}>
                <button
                  type="button"
                  onClick={() => setDesignMode("vault")}
                  data-photo-overlay={designMode === "vault" ? "true" : undefined}
                  style={designMode === "vault" ? { color: "#FFFFFF" } : undefined}
                  className={`py-2.5 px-3 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap border-2 ${
                    designMode === "vault"
                      ? "bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] text-white border-[#1D4ED8] shadow-[0_6px_16px_rgba(26,99,245,0.28)]"
                      : "bg-white text-[#1E3A8A] border-[#BFDBFE] hover:border-[#1A63F5]"
                  }`}
                >
                  <Palette className="w-3.5 h-3.5 shrink-0" />
                  <span>ZebAlpha Vault</span>
                </button>

                <button
                  type="button"
                  onClick={() => setDesignMode("upload")}
                  data-photo-overlay={designMode === "upload" ? "true" : undefined}
                  style={designMode === "upload" ? { color: "#FFFFFF" } : undefined}
                  className={`py-2.5 px-3 rounded-xl text-[11px] sm:text-xs font-black uppercase tracking-wider transition-all flex items-center justify-center gap-1.5 cursor-pointer whitespace-nowrap border-2 ${
                    designMode === "upload"
                      ? "bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] text-white border-[#1D4ED8] shadow-[0_6px_16px_rgba(26,99,245,0.28)]"
                      : "bg-white text-[#1E3A8A] border-[#BFDBFE] hover:border-[#1A63F5]"
                  }`}
                >
                  <Upload className="w-3.5 h-3.5 shrink-0" />
                  <span>Upload My Own</span>
                </button>
              </div>

              {/* MODE A: Customer File Upload */}
              {designMode === "upload" && (
                <div className="space-y-3 animate-in fade-in duration-200">
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/png,image/jpeg,image/webp,image/svg+xml,application/pdf"
                    onChange={handleFileChange}
                    className="hidden"
                  />

                  {uploadedPreviewUrl ? (
                    <div className={`p-3 rounded-2xl flex items-center justify-between gap-3 ${subSurface}`}>
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="w-12 h-12 rounded-xl overflow-hidden shrink-0 flex items-center justify-center p-1 border-2 bg-white border-[#93C5FD]">
                          <img
                            src={uploadedPreviewUrl}
                            alt="Uploaded artwork"
                            className="w-full h-full object-contain"
                          />
                        </div>
                        <div className="min-w-0">
                          <p className="text-xs font-black truncate text-[#0B1F3A]">
                            {uploadedFile?.name}
                          </p>
                          <p className="text-[10px] font-bold text-[#15803D]">
                            {uploadedFile ? `${(uploadedFile.size / (1024 * 1024)).toFixed(2)} MB • Ready for print` : ""}
                          </p>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        data-photo-overlay="true"
                        style={{ color: "#FFFFFF" }}
                        className="px-3.5 py-2 rounded-xl text-xs font-black bg-[#1A63F5] hover:bg-[#1D4ED8] text-white transition-colors shrink-0 cursor-pointer shadow-xs"
                      >
                        Change
                      </button>
                    </div>
                  ) : (
                    <div
                      onClick={() => fileInputRef.current?.click()}
                      className="border-2 border-dashed border-[#60A5FA] hover:border-[#1A63F5] bg-[#F0F7FF] rounded-2xl p-6 text-center cursor-pointer transition-all group space-y-2"
                    >
                      <div
                        data-photo-overlay="true"
                        className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-[#1A63F5] text-white shadow-md group-hover:scale-105 transition-transform"
                      >
                        <Upload className="w-6 h-6" />
                      </div>
                      <p className="text-xs sm:text-sm font-black text-[#0B1F3A]">
                        Tap to Upload Your Custom Artwork
                      </p>
                      <p className="text-[10.5px] font-semibold text-slate-500">
                        High-res PNG, JPG, SVG, WebP, or PDF up to 25MB
                      </p>
                      <span
                        data-photo-overlay="true"
                        style={{ color: "#FFFFFF" }}
                        className="inline-flex items-center gap-1.5 mt-1 rounded-full bg-[#1A63F5] px-4 py-1.5 text-[10.5px] font-black uppercase tracking-wider text-white shadow-xs"
                      >
                        Choose File
                      </span>
                    </div>
                  )}
                </div>
              )}

              {/* MODE B: ZebAlpha Preset Vault */}
              {designMode === "vault" && (
                <div className="space-y-3 animate-in fade-in duration-200">
                  {/* Highlighted Category Pills */}
                  <div className="flex items-center gap-1.5 overflow-x-auto pb-1 no-scrollbar">
                    {dynamicCategories.map((cat) => {
                      const active = selectedCategory === cat.id;
                      return (
                        <button
                          key={cat.id}
                          type="button"
                          onClick={() => setSelectedCategory(cat.id)}
                          data-photo-overlay={active ? "true" : undefined}
                          style={active ? { color: "#FFFFFF" } : undefined}
                          className={`px-3 py-1.5 rounded-full text-[10.5px] font-black uppercase tracking-wider whitespace-nowrap transition-all cursor-pointer border-2 ${
                            active
                              ? "bg-gradient-to-r from-[#2563EB] to-[#1A63F5] text-white border-[#1D4ED8] shadow-sm"
                              : "bg-white text-[#1E3A8A] border-[#BFDBFE] hover:border-[#1A63F5] hover:bg-[#EFF6FF]"
                          }`}
                        >
                          {cat.label}
                        </button>
                      );
                    })}
                  </div>

                  {/* Preset Graphics Grid */}
                  {filteredPresets.length === 0 ? (
                    <div className={`p-8 rounded-2xl border-2 border-dashed text-center space-y-2 ${subSurface}`}>
                      <p className="text-xs font-black text-[#0B1F3A]">No artwork presets in this category</p>
                      <p className="text-[10.5px] font-semibold text-slate-500">
                        Switch to &quot;Upload My Own&quot; to preview &amp; print your custom graphics.
                      </p>
                      <button
                        type="button"
                        onClick={() => setDesignMode("upload")}
                        data-photo-overlay="true"
                        style={{ color: "#FFFFFF" }}
                        className="mt-1 px-4 py-2 rounded-full bg-gradient-to-r from-[#2563EB] to-[#1A63F5] text-white text-[10.5px] font-black uppercase tracking-wider cursor-pointer shadow-sm"
                      >
                        Upload Custom Graphic
                      </button>
                    </div>
                  ) : (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 max-h-[268px] overflow-y-auto pr-1 no-scrollbar">
                      {filteredPresets.map((preset) => {
                        const isSelected = activePreset?.id === preset.id;
                        return (
                          <div
                            key={preset.id}
                            onClick={() => {
                              applyPresetDefaults(preset, apparelBases);
                              setLinkedFromHomepage(false);
                            }}
                            className={`group relative rounded-2xl border-2 p-2 flex flex-col items-center cursor-pointer transition-all ${
                              isSelected
                                ? "border-[#1A63F5] ring-2 ring-[#93C5FD] bg-[#EFF6FF] shadow-sm"
                                : "border-[#DBEAFE] bg-white hover:border-[#60A5FA]"
                            }`}
                          >
                            <div className="w-full aspect-square rounded-xl overflow-hidden mb-1.5 flex items-center justify-center p-1.5 bg-[#F8FBFF]">
                              <img
                                src={IMAGE_VARIANTS.productGridCard(preset.imageUrl)}
                                alt={preset.title}
                                loading="lazy"
                                decoding="async"
                                className="w-full h-full object-contain group-hover:scale-105 transition-transform duration-300"
                              />
                            </div>
                            <span className="text-[10.5px] font-extrabold truncate max-w-full text-center text-[#0B1F3A]">
                              {preset.title}
                            </span>
                            {isSelected && (
                              <div
                                data-photo-overlay="true"
                                style={{ color: "#FFFFFF" }}
                                className="absolute top-1.5 right-1.5 h-5 w-5 rounded-full bg-[#1A63F5] flex items-center justify-center text-white text-[10px] font-black shadow"
                              >
                                ✓
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* STEP 2: Select Apparel Base */}
            <div className={`p-4 sm:p-5 rounded-3xl space-y-3.5 ${cardSurface}`}>
              <div className="flex items-center gap-2.5">
                <span
                  data-photo-overlay="true"
                  style={{ color: "#FFFFFF" }}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1A63F5] text-white text-xs font-black shadow-xs"
                >
                  2
                </span>
                <h3 className="text-xs sm:text-base font-black uppercase tracking-wider text-[#0B1F3A]">
                  Select Apparel Base
                </h3>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {apparelBases.map((base) => {
                  const isSelected = selectedGarment === base.id;
                  return (
                    <button
                      key={base.id}
                      type="button"
                      onClick={() => handleSelectApparelBase(base)}
                      className={`p-3 rounded-2xl border-2 text-left transition-all cursor-pointer relative flex flex-col justify-between active:scale-95 ${
                        isSelected
                          ? "border-[#1A63F5] bg-[#EFF6FF] ring-2 ring-[#93C5FD]/80 shadow-md"
                          : "border-[#BFDBFE] bg-white hover:border-[#1A63F5]"
                      }`}
                    >
                      <div className="flex items-center justify-between gap-1">
                        <span
                          data-photo-overlay={isSelected ? "true" : undefined}
                          style={isSelected ? { color: "#FFFFFF" } : undefined}
                          className={`text-[9px] font-black px-2 py-0.5 rounded-full font-mono uppercase whitespace-nowrap ${
                            isSelected
                              ? "bg-[#1A63F5] text-white"
                              : "bg-[#EFF6FF] text-[#1D4ED8] border border-[#BFDBFE]"
                          }`}
                        >
                          {base.gsm}
                        </span>
                        {base.badge && (
                          <span className="text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase whitespace-nowrap bg-white text-[#1A63F5] border border-[#93C5FD]">
                            {base.badge}
                          </span>
                        )}
                      </div>
                      <div className="mt-2.5">
                        <p className="text-xs font-black leading-tight text-[#0B1F3A]">{base.name}</p>
                        <div className="mt-1.5 flex items-center justify-between">
                          <p className="text-sm font-black font-mono text-[#15803D]">
                            ₹{base.basePrice}
                          </p>
                          {isSelected && (
                            <span
                              data-photo-overlay="true"
                              style={{ color: "#FFFFFF" }}
                              className="flex h-4 w-4 items-center justify-center rounded-full bg-[#1A63F5] text-white text-[9px] font-black"
                            >
                              ✓
                            </span>
                          )}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* STEP 3: Color, Placement & Sizing */}
            <div className={`p-4 sm:p-5 rounded-3xl space-y-5 ${cardSurface}`}>
              <div className="flex items-center gap-2.5">
                <span
                  data-photo-overlay="true"
                  style={{ color: "#FFFFFF" }}
                  className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1A63F5] text-white text-xs font-black shadow-xs"
                >
                  3
                </span>
                <h3 className="text-xs sm:text-base font-black uppercase tracking-wider text-[#0B1F3A]">
                  Color, Placement &amp; Size
                </h3>
              </div>

              {/* Garment Color Swatches */}
              <div>
                <label className="text-[11px] font-extrabold block mb-2.5 uppercase tracking-wider text-slate-600">
                  Garment Color:{" "}
                  <strong className="text-[#1A63F5]">{selectedColor.name}</strong>
                </label>
                <div className="flex items-center gap-2.5 flex-wrap">
                  {GARMENT_COLORS.map((col) => {
                    const isSelected = selectedColor.name === col.name;
                    return (
                      <button
                        key={col.name}
                        type="button"
                        onClick={() => setSelectedColor(col)}
                        title={col.name}
                        aria-label={`Select color ${col.name}`}
                        className={`h-10 w-10 rounded-full border-2 transition-all cursor-pointer flex items-center justify-center ${
                          isSelected
                            ? "border-[#1A63F5] scale-110 ring-4 ring-[#93C5FD] shadow-md"
                            : "border-[#93C5FD] hover:border-[#1A63F5]"
                        }`}
                        style={{ backgroundColor: col.hex }}
                      >
                        {isSelected && (
                          <span
                            className={`h-3 w-3 rounded-full ring-2 ring-[#1A63F5]/40 ${
                              col.isDark ? "bg-white" : "bg-[#0B1F3A]"
                            }`}
                          />
                        )}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Print Placement Buttons */}
              <div>
                <label className="text-[11px] font-extrabold block mb-2 uppercase tracking-wider text-slate-600">
                  Print Placement{" "}
                  <span className="font-bold normal-case text-[#1A63F5]">
                    (Tap to Auto-Flip Front / Back)
                  </span>
                </label>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {[
                    { id: "front_chest", label: "Front Chest" },
                    { id: "full_front", label: "Full Front" },
                    { id: "pocket", label: "Left Pocket" },
                    { id: "back", label: "Full Back" },
                  ].map((p) => {
                    const active = selectedPlacement === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        onClick={() => setSelectedPlacement(p.id as PlacementPosition)}
                        data-photo-overlay={active ? "true" : undefined}
                        style={active ? { color: "#FFFFFF" } : undefined}
                        className={`py-2.5 px-3 rounded-xl text-xs font-black transition-all text-center cursor-pointer border-2 whitespace-nowrap active:scale-95 ${
                          active
                            ? "bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] text-white border-[#1D4ED8] shadow-[0_6px_16px_rgba(26,99,245,0.26)]"
                            : "bg-white border-[#93C5FD] text-[#1E3A8A] hover:border-[#1A63F5] hover:bg-[#EFF6FF]"
                        }`}
                      >
                        {p.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Size & Quantity Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-1">
                <div>
                  <label className="text-[11px] font-extrabold block mb-2 uppercase tracking-wider text-slate-600">
                    Target Size <span className="font-bold normal-case text-[#1A63F5]">(Updates Live Preview)</span>
                  </label>
                  <div className="flex items-center gap-2 flex-wrap">
                    {currentAvailableSizes.map((sz) => {
                      const active = selectedSize === sz;
                      return (
                        <button
                          key={sz}
                          type="button"
                          onClick={() => setSelectedSize(sz)}
                          data-photo-overlay={active ? "true" : undefined}
                          style={active ? { color: "#FFFFFF" } : undefined}
                          className={`min-w-[44px] px-3.5 py-2 rounded-xl text-xs font-black transition-all cursor-pointer border-2 active:scale-95 ${
                            active
                              ? "bg-gradient-to-r from-[#2563EB] to-[#1A63F5] text-white border-[#1D4ED8] shadow-[0_4px_14px_rgba(26,99,245,0.28)] scale-105"
                              : "bg-white border-[#93C5FD] text-[#0B1F3A] hover:border-[#1A63F5] hover:bg-[#EFF6FF]"
                          }`}
                        >
                          {sz}
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-extrabold block mb-2 uppercase tracking-wider text-slate-600">
                    Quantity
                  </label>
                  <div className="flex items-center gap-3">
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                      className="h-10 w-10 rounded-xl font-black flex items-center justify-center text-base border-2 bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8] hover:bg-[#1A63F5] hover:text-white cursor-pointer active:scale-95 transition"
                    >
                      −
                    </button>
                    <span className="text-base font-black w-8 text-center text-[#0B1F3A]">
                      {quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => setQuantity((q) => q + 1)}
                      className="h-10 w-10 rounded-xl font-black flex items-center justify-center text-base border-2 bg-[#EFF6FF] border-[#93C5FD] text-[#1D4ED8] hover:bg-[#1A63F5] hover:text-white cursor-pointer active:scale-95 transition"
                    >
                      +
                    </button>
                    <span className="text-[10.5px] font-extrabold text-[#15803D]">
                      {quantity >= 5 ? "Bulk Print Ready" : "Single Print OK"}
                    </span>
                  </div>
                </div>
              </div>
            </div>

            {/* STEP 4: Flipkart-Style Full Delivery Address & Contact Details + Step 5 Checkout CTA */}
            <div ref={formRef}>
              <form
                onSubmit={validateAndOpenCheckout}
                className={`p-4 sm:p-5 rounded-3xl space-y-4 ${cardSurface}`}
              >
                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2.5">
                    <span
                      data-photo-overlay="true"
                      style={{ color: "#FFFFFF" }}
                      className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-[#1A63F5] text-white text-xs font-black shadow-xs"
                    >
                      4
                    </span>
                    <h3 className="text-xs sm:text-base font-black uppercase tracking-wider text-[#0B1F3A]">
                      Delivery Address &amp; Contact
                    </h3>
                  </div>

                  {savedAddrLoaded && (
                    <span className="inline-flex items-center gap-1 rounded-full bg-[#DCFCE7] border border-[#86EFAC] px-2.5 py-0.5 text-[10px] font-black text-[#15803D]">
                      <Check className="h-3 w-3 stroke-[3]" /> Saved Address Auto-Filled
                    </span>
                  )}
                </div>

                {!user && (
                  <div className="flex items-center justify-between gap-2 rounded-2xl bg-[#EFF6FF] border border-[#93C5FD] px-3.5 py-2.5 text-xs">
                    <p className="font-semibold text-[#1E3A8A]">
                      Sign in so this custom order saves straight into your <strong>My Orders</strong> page.
                    </p>
                    <Link
                      href="/login?redirect=/customize"
                      data-photo-overlay="true"
                      style={{ color: "#FFFFFF" }}
                      className="shrink-0 rounded-xl bg-[#1A63F5] px-3 py-1.5 text-[10.5px] font-black uppercase text-white"
                    >
                      Sign In
                    </Link>
                  </div>
                )}

                {/* Contact Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-extrabold block mb-1 text-[#0B1F3A]">
                      Full Name <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <User className="absolute left-3 top-3 w-4 h-4 text-[#1A63F5]" />
                      <input
                        type="text"
                        required
                        placeholder="e.g. Rahul Adhikary"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl text-xs font-semibold focus:outline-none ${inputSurface}`}
                      />
                    </div>
                  </div>

                  <div>
                    <label className="text-[11px] font-extrabold block mb-1 text-[#0B1F3A]">
                      10-Digit Mobile / WhatsApp <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <Phone className="absolute left-3 top-3 w-4 h-4 text-[#1A63F5]" />
                      <input
                        type="tel"
                        inputMode="numeric"
                        maxLength={10}
                        required
                        placeholder="e.g. 9876543210"
                        value={whatsappPhone}
                        onChange={(e) => setWhatsappPhone(e.target.value.replace(/[^0-9]/g, "").slice(0, 10))}
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl text-xs font-semibold focus:outline-none ${inputSurface}`}
                      />
                    </div>
                  </div>
                </div>

                {/* Email + Pincode Row */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-extrabold block mb-1 text-[#0B1F3A]">
                      Pincode (6 Digits) <span className="text-rose-500">*</span>
                    </label>
                    <div className="relative">
                      <MapPin className="absolute left-3 top-3 w-4 h-4 text-[#1A63F5]" />
                      <input
                        type="text"
                        inputMode="numeric"
                        maxLength={6}
                        required
                        placeholder="e.g. 741254"
                        value={pincode}
                        onChange={(e) => setPincode(e.target.value.replace(/[^0-9]/g, "").slice(0, 6))}
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl text-xs font-semibold focus:outline-none ${inputSurface}`}
                      />
                    </div>
                    {lookingUpPin && (
                      <p className="mt-1 text-[10px] font-bold text-[#1A63F5]">
                        Detecting City &amp; State...
                      </p>
                    )}
                    {pincodeStatus && !lookingUpPin && (
                      <p className="mt-1 text-[10px] font-extrabold text-[#15803D]">
                        ✓ {pincodeStatus}
                      </p>
                    )}
                  </div>

                  <div>
                    <label className="text-[11px] font-extrabold block mb-1 text-[#0B1F3A]">
                      Email Address <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <div className="relative">
                      <Mail className="absolute left-3 top-3 w-4 h-4 text-[#1A63F5]" />
                      <input
                        type="email"
                        placeholder="e.g. yourname@gmail.com"
                        value={customerEmail}
                        onChange={(e) => setCustomerEmail(e.target.value)}
                        className={`w-full pl-9 pr-3 py-2.5 rounded-xl text-xs font-semibold focus:outline-none ${inputSurface}`}
                      />
                    </div>
                  </div>
                </div>

                {/* City & State Row (Flipkart Standard) */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-extrabold block mb-1 text-[#0B1F3A]">
                      City / District / Town <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Kolkata / Nadia"
                      value={city}
                      onChange={(e) => setCity(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold focus:outline-none ${inputSurface}`}
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-extrabold block mb-1 text-[#0B1F3A]">
                      State <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      list="zebalpha-indian-states"
                      required
                      placeholder="e.g. West Bengal"
                      value={stateName}
                      onChange={(e) => setStateName(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold focus:outline-none ${inputSurface}`}
                    />
                    <datalist id="zebalpha-indian-states">
                      {INDIAN_STATES.map((st) => (
                        <option key={st} value={st} />
                      ))}
                    </datalist>
                  </div>
                </div>

                {/* House / Flat / Building + Road / Area / Colony */}
                <div>
                  <label className="text-[11px] font-extrabold block mb-1 text-[#0B1F3A]">
                    House No., Flat, Building Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Flat 2B, Shanti Nilay, Station Road"
                    value={houseLine}
                    onChange={(e) => setHouseLine(e.target.value)}
                    className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold focus:outline-none ${inputSurface}`}
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="text-[11px] font-extrabold block mb-1 text-[#0B1F3A]">
                      Road Name, Area, Colony / Village <span className="text-rose-500">*</span>
                    </label>
                    <input
                      type="text"
                      required
                      placeholder="e.g. Birnagar Ward 4, Near Market"
                      value={areaStreet}
                      onChange={(e) => setAreaStreet(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold focus:outline-none ${inputSurface}`}
                    />
                  </div>

                  <div>
                    <label className="text-[11px] font-extrabold block mb-1 text-[#0B1F3A]">
                      Landmark <span className="font-normal text-slate-400">(Optional)</span>
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Opposite SBI ATM / Kali Mandir"
                      value={landmark}
                      onChange={(e) => setLandmark(e.target.value)}
                      className={`w-full px-3.5 py-2.5 rounded-xl text-xs font-semibold focus:outline-none ${inputSurface}`}
                    />
                  </div>
                </div>

                {/* Address Type Pills (Home / Work) */}
                <div>
                  <label className="text-[11px] font-extrabold block mb-1.5 uppercase tracking-wider text-slate-600">
                    Type of Address
                  </label>
                  <div className="flex items-center gap-2.5">
                    {(["Home", "Work"] as const).map((type) => {
                      const active = addressType === type;
                      return (
                        <button
                          key={type}
                          type="button"
                          onClick={() => setAddressType(type)}
                          data-photo-overlay={active ? "true" : undefined}
                          style={active ? { color: "#FFFFFF" } : undefined}
                          className={`inline-flex items-center gap-1.5 px-4 py-2 rounded-full text-xs font-black border-2 transition cursor-pointer active:scale-95 ${
                            active
                              ? "bg-[#1A63F5] border-[#1D4ED8] text-white shadow-sm"
                              : "bg-white border-[#93C5FD] text-[#1E3A8A] hover:bg-[#EFF6FF]"
                          }`}
                        >
                          {type === "Home" ? <Home className="h-3.5 w-3.5" /> : <Briefcase className="h-3.5 w-3.5" />}
                          <span>{type}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Special Print Instructions */}
                <div>
                  <label className="text-[11px] font-extrabold block mb-1 text-[#0B1F3A]">
                    Special Print Notes <span className="font-normal text-slate-400">(Optional)</span>
                  </label>
                  <textarea
                    rows={2}
                    placeholder="e.g. Keep front print extra vibrant / slightly higher on chest..."
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    className={`w-full p-3 rounded-xl text-xs font-semibold focus:outline-none resize-none ${inputSurface}`}
                  />
                </div>

                {/* Payment Policy & Summary Box (NO COD — ₹79 Prepaid Mandatory) */}
                <div className="rounded-2xl bg-[#F0F7FF] border-2 border-[#93C5FD] p-4 space-y-2.5">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-black uppercase tracking-wider text-[#1D4ED8]">
                      <ShieldCheck className="h-4 w-4 text-[#1A63F5]" />
                      Custom Order Payment Policy
                    </span>
                    <span className="rounded-full bg-rose-50 border border-rose-200 px-2.5 py-0.5 text-[9.5px] font-black uppercase text-rose-700">
                      No COD • ₹79 Prepaid Required
                    </span>
                  </div>

                  <p className="text-[11px] font-semibold text-slate-600 leading-relaxed">
                    Because custom garments are printed exclusively for you,{" "}
                    <strong className="text-[#0B1F3A]">₹79 prepaid advance via Razorpay</strong> is required to confirm your order. Pay the remaining{" "}
                    <strong className="text-[#15803D]">₹{Math.max(0, estimatedTotal - MIN_PREPAID_ADVANCE)}</strong> on delivery (or pay full online on checkout).
                  </p>

                  <div className="pt-2 border-t border-[#BFDBFE] flex items-center justify-between text-xs">
                    <span className="font-bold text-slate-600">
                      {selectedBase?.name} ({selectedColor.name}, {selectedSize}) × {quantity}
                    </span>
                    <span className="font-mono font-black text-[#0B1F3A]">₹{estimatedTotal}</span>
                  </div>
                  <div className="flex items-center justify-between text-xs sm:text-sm font-black">
                    <span className="text-[#1D4ED8]">Prepaid Advance to Confirm:</span>
                    <span className="font-mono text-base text-[#1A63F5]">
                      ₹{Math.min(MIN_PREPAID_ADVANCE, estimatedTotal)}
                    </span>
                  </div>
                </div>

                {errorMsg && (
                  <div className="p-3 rounded-xl bg-rose-50 border-2 border-rose-200 flex items-center gap-2 text-rose-700 text-xs font-bold">
                    <AlertCircle className="w-4 h-4 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                {/* Bold Royal Blue Proceed to Checkout CTA */}
                <button
                  type="submit"
                  data-photo-overlay="true"
                  style={{ color: "#FFFFFF" }}
                  className="w-full py-4 px-5 rounded-2xl bg-gradient-to-r from-[#2563EB] via-[#1A63F5] to-[#1D4ED8] hover:brightness-105 active:scale-[0.98] text-white font-black uppercase tracking-wider text-xs sm:text-sm transition-all shadow-[0_12px_28px_rgba(26,99,245,0.32)] border border-[#1D4ED8] flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Lock className="w-4 h-4" />
                  <span>
                    Proceed to Checkout — Pay ₹{Math.min(MIN_PREPAID_ADVANCE, estimatedTotal)} Now
                  </span>
                  <ArrowRight className="w-4 h-4" />
                </button>

                <p className="text-[10.5px] font-semibold text-center text-slate-500">
                  🔒 Razorpay Protected • Order saved to My Orders + WhatsApp proof within 30 mins
                </p>
              </form>
            </div>
          </div>
        </div>
      </main>

      <Footer />
    </div>
  );
}
