"use client";

import { useEffect, useRef, useState, useCallback } from "react";
import { createPortal } from "react-dom";
import { useRouter } from "next/navigation";
import jsQR from "jsqr";
import {
  X,
  Flashlight,
  FlashlightOff,
  ImagePlus,
  Store,
  CheckCircle2,
  AlertCircle,
  RefreshCw,
  Loader2,
  ArrowRight,
  SwitchCamera,
  Keyboard,
} from "lucide-react";
import { parseShopQrPayload } from "@/lib/shopQrResolver";

interface ShopQrScannerModalProps {
  isOpen: boolean;
  onClose: () => void;
}

interface BarcodeDetectorLike {
  detect: (source: ImageBitmapSource) => Promise<Array<{ rawValue?: string }>>;
}

type ScanStatus =
  | "starting"
  | "scanning"
  | "resolving"
  | "success"
  | "error"
  | "permission_denied";

export function ShopQrScannerModal({ isOpen, onClose }: ShopQrScannerModalProps) {
  const router = useRouter();
  const [mounted, setMounted] = useState(false);
  const [status, setStatus] = useState<ScanStatus>("starting");
  const [statusMessage, setStatusMessage] = useState("Point camera at a ZebAlpha Seller Shop QR");
  const [foundShopName, setFoundShopName] = useState<string | null>(null);
  const [torchSupported, setTorchSupported] = useState(false);
  const [torchOn, setTorchOn] = useState(false);
  const [facingMode, setFacingMode] = useState<"environment" | "user">("environment");
  const [showManualInput, setShowManualInput] = useState(false);
  const [manualCode, setManualCode] = useState("");
  const [isDecodingImage, setIsDecodingImage] = useState(false);

  const videoRef = useRef<HTMLVideoElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const lastFrameScanMsRef = useRef<number>(0);
  const handlingCodeRef = useRef<boolean>(false);
  const isMountedRef = useRef<boolean>(true);
  const detectorRef = useRef<BarcodeDetectorLike | null>(null);

  useEffect(() => {
    setMounted(true);
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  const stopCamera = useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => {
        try {
          track.stop();
        } catch {
          // Ignore track stop errors
        }
      });
      streamRef.current = null;
    }
    if (videoRef.current) {
      try {
        videoRef.current.srcObject = null;
      } catch {
        // Ignore
      }
    }
    setTorchOn(false);
    setTorchSupported(false);
  }, []);

  const handleClose = useCallback(() => {
    stopCamera();
    handlingCodeRef.current = false;
    onClose();
  }, [stopCamera, onClose]);

  const handleDetectedRawValue = useCallback(
    async (rawValue: string) => {
      if (handlingCodeRef.current || !isMountedRef.current) return;
      handlingCodeRef.current = true;

      const hostname =
        typeof window !== "undefined" ? window.location.hostname : "zebalpha.shop";
      const parsed = parseShopQrPayload(rawValue, hostname);

      if (parsed.kind === "invalid") {
        try {
          navigator.vibrate?.([40, 40, 40]);
        } catch {}
        setStatus("error");
        setStatusMessage(parsed.reason);
        return;
      }

      if (parsed.kind === "direct_route") {
        stopCamera();
        try {
          navigator.vibrate?.(80);
        } catch {}
        setStatus("success");
        setFoundShopName(parsed.label);
        setStatusMessage("Verified Seller Shop QR detected!");
        window.setTimeout(() => {
          if (!isMountedRef.current) return;
          onClose();
          router.push(parsed.path);
        }, 420);
        return;
      }

      // Raw store slug / seller UUID / shop name -> resolve cleanly via lightweight API
      setStatus("resolving");
      setStatusMessage("Finding Seller Shop on ZebAlpha...");
      try {
        const res = await fetch(
          `/api/store/resolve-qr?code=${encodeURIComponent(parsed.lookupValue)}`
        );
        const data = await res.json().catch(() => ({}));
        if (!isMountedRef.current) return;

        if (res.ok && data?.found && typeof data.path === "string") {
          stopCamera();
          try {
            navigator.vibrate?.(80);
          } catch {}
          setStatus("success");
          setFoundShopName(
            data.businessName ? `Entering ${data.businessName}` : "Entering Seller Shop"
          );
          setStatusMessage("Verified Seller Shop found!");
          window.setTimeout(() => {
            if (!isMountedRef.current) return;
            onClose();
            router.push(data.path);
          }, 420);
          return;
        }

        setStatus("error");
        setStatusMessage(
          typeof data?.error === "string"
            ? data.error
            : "This QR is not linked to an active ZebAlpha Seller Shop."
        );
      } catch {
        if (!isMountedRef.current) return;
        setStatus("error");
        setStatusMessage("Network error while verifying shop QR. Please try again.");
      }
    },
    [onClose, router, stopCamera]
  );

  const scanFrameLoop = useCallback(() => {
    if (!isMountedRef.current || handlingCodeRef.current) return;

    const video = videoRef.current;
    if (!video || video.readyState < 2 || video.videoWidth === 0 || video.videoHeight === 0) {
      rafRef.current = requestAnimationFrame(scanFrameLoop);
      return;
    }

    const now = performance.now();
    // Scan at ~7 FPS to stay razor-responsive while keeping mobile CPU/battery cool
    if (now - lastFrameScanMsRef.current < 140) {
      rafRef.current = requestAnimationFrame(scanFrameLoop);
      return;
    }
    lastFrameScanMsRef.current = now;

    // 1. Native hardware BarcodeDetector when supported
    if (detectorRef.current) {
      detectorRef.current
        .detect(video)
        .then((barcodes) => {
          if (!isMountedRef.current || handlingCodeRef.current) return;
          const match = barcodes?.find((b) => b?.rawValue && b.rawValue.trim().length > 0);
          if (match?.rawValue) {
            void handleDetectedRawValue(match.rawValue);
            return;
          }
          rafRef.current = requestAnimationFrame(scanFrameLoop);
        })
        .catch(() => {
          // Disable broken native detector and fall back to jsQR immediately
          detectorRef.current = null;
          if (isMountedRef.current && !handlingCodeRef.current) {
            rafRef.current = requestAnimationFrame(scanFrameLoop);
          }
        });
      return;
    }

    // 2. Universal cross-browser jsQR fallback (works on iOS Safari, Firefox, Android WebView)
    const canvas = canvasRef.current;
    if (canvas) {
      const maxDim = 640;
      const scale = Math.min(1, maxDim / Math.max(video.videoWidth, video.videoHeight));
      const w = Math.max(1, Math.floor(video.videoWidth * scale));
      const h = Math.max(1, Math.floor(video.videoHeight * scale));
      if (canvas.width !== w || canvas.height !== h) {
        canvas.width = w;
        canvas.height = h;
      }
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (ctx) {
        ctx.drawImage(video, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const decoded = jsQR(imageData.data, w, h, { inversionAttempts: "dontInvert" });
        if (decoded?.data) {
          void handleDetectedRawValue(decoded.data);
          return;
        }
      }
    }

    rafRef.current = requestAnimationFrame(scanFrameLoop);
  }, [handleDetectedRawValue]);

  const startCamera = useCallback(
    async (preferredFacing: "environment" | "user" = facingMode) => {
      stopCamera();
      handlingCodeRef.current = false;
      setFoundShopName(null);
      setStatus("starting");
      setStatusMessage("Opening camera...");

      // Initialize native BarcodeDetector once if supported
      if (typeof window !== "undefined" && !detectorRef.current) {
        const win = window as unknown as {
          BarcodeDetector?: new (opts: { formats: string[] }) => BarcodeDetectorLike;
        };
        if (typeof win.BarcodeDetector === "function") {
          try {
            detectorRef.current = new win.BarcodeDetector({ formats: ["qr_code"] });
          } catch {
            detectorRef.current = null;
          }
        }
      }

      if (typeof navigator === "undefined" || !navigator.mediaDevices?.getUserMedia) {
        setStatus("permission_denied");
        setStatusMessage(
          "Live camera is unavailable on this browser. Upload a QR photo from gallery or enter the shop link below."
        );
        return;
      }

      try {
        let stream: MediaStream;
        try {
          stream = await navigator.mediaDevices.getUserMedia({
            video: {
              facingMode: { ideal: preferredFacing },
              width: { ideal: 1280 },
              height: { ideal: 720 },
            },
            audio: false,
          });
        } catch {
          // Fallback to any available camera (e.g. desktop webcam)
          stream = await navigator.mediaDevices.getUserMedia({
            video: true,
            audio: false,
          });
        }

        if (!isMountedRef.current) {
          stream.getTracks().forEach((t) => t.stop());
          return;
        }

        streamRef.current = stream;

        // Detect torch / flashlight support on rear mobile cameras
        const videoTrack = stream.getVideoTracks()[0];
        if (videoTrack && typeof videoTrack.getCapabilities === "function") {
          try {
            const caps = videoTrack.getCapabilities() as MediaTrackCapabilities & {
              torch?: boolean;
            };
            setTorchSupported(Boolean(caps?.torch));
          } catch {
            setTorchSupported(false);
          }
        }

        const video = videoRef.current;
        if (video) {
          video.srcObject = stream;
          video.setAttribute("playsinline", "true");
          await video.play().catch(() => {});
        }

        if (!isMountedRef.current) return;
        setStatus("scanning");
        setStatusMessage("Align Seller Shop QR inside the frame");
        rafRef.current = requestAnimationFrame(scanFrameLoop);
      } catch (err: unknown) {
        if (!isMountedRef.current) return;
        const name =
          typeof err === "object" && err !== null && "name" in err
            ? String((err as { name?: unknown }).name || "")
            : "";
        setStatus("permission_denied");
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setStatusMessage(
            "Camera permission was blocked. Allow camera access, or upload a Shop QR photo from your gallery."
          );
        } else {
          setStatusMessage(
            "Couldn't start camera on this device. Tap Gallery below to scan a saved Seller Shop QR photo."
          );
        }
      }
    },
    [facingMode, scanFrameLoop, stopCamera]
  );

  // Open / close lifecycle + ESC key + tab hidden cleanup
  useEffect(() => {
    if (!isOpen) {
      stopCamera();
      return;
    }

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    void startCamera(facingMode);

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
    };
    const onVisibility = () => {
      if (document.visibilityState === "hidden") {
        stopCamera();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener("keydown", onKeyDown);
      document.removeEventListener("visibilitychange", onVisibility);
      stopCamera();
    };
  }, [isOpen, facingMode, handleClose, startCamera, stopCamera]);

  const toggleTorch = async () => {
    const track = streamRef.current?.getVideoTracks()?.[0];
    if (!track || !torchSupported) return;
    const next = !torchOn;
    try {
      await track.applyConstraints({
        advanced: [{ torch: next } as MediaTrackConstraintSet],
      });
      setTorchOn(next);
    } catch {
      setTorchSupported(false);
    }
  };

  const handleSwitchCamera = () => {
    const next = facingMode === "environment" ? "user" : "environment";
    setFacingMode(next);
  };

  const handleRetryScan = () => {
    handlingCodeRef.current = false;
    setFoundShopName(null);
    if (streamRef.current) {
      setStatus("scanning");
      setStatusMessage("Align Seller Shop QR inside the frame");
      rafRef.current = requestAnimationFrame(scanFrameLoop);
    } else {
      void startCamera(facingMode);
    }
  };

  const handleGalleryUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setIsDecodingImage(true);
    handlingCodeRef.current = false;
    setStatus("resolving");
    setStatusMessage("Reading QR code from image...");

    try {
      const objectUrl = URL.createObjectURL(file);
      const img = await new Promise<HTMLImageElement>((resolve, reject) => {
        const el = new Image();
        el.onload = () => resolve(el);
        el.onerror = () => reject(new Error("Image load failed"));
        el.src = objectUrl;
      });

      const maxDim = 1200;
      const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
      const w = Math.max(1, Math.floor((img.naturalWidth || 1) * scale));
      const h = Math.max(1, Math.floor((img.naturalHeight || 1) * scale));

      const canvas = document.createElement("canvas");
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext("2d", { willReadFrequently: true });

      let decodedText: string | null = null;
      if (ctx) {
        ctx.drawImage(img, 0, 0, w, h);
        const imageData = ctx.getImageData(0, 0, w, h);
        const qr = jsQR(imageData.data, w, h, { inversionAttempts: "attemptBoth" });
        if (qr?.data) {
          decodedText = qr.data;
        }
      }

      if (!decodedText && detectorRef.current) {
        try {
          const hits = await detectorRef.current.detect(img);
          decodedText = hits.find((b) => b?.rawValue)?.rawValue || null;
        } catch {
          // Ignore
        }
      }

      URL.revokeObjectURL(objectUrl);

      if (decodedText) {
        await handleDetectedRawValue(decodedText);
      } else {
        setStatus("error");
        setStatusMessage(
          "No QR code found in this photo. Please choose a clear ZebAlpha Seller Shop QR image."
        );
      }
    } catch {
      setStatus("error");
      setStatusMessage("Could not read this image. Please try another QR screenshot or photo.");
    } finally {
      setIsDecodingImage(false);
    }
  };

  const handleManualSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = manualCode.trim();
    if (!trimmed) return;
    handlingCodeRef.current = false;
    void handleDetectedRawValue(trimmed);
  };

  if (!isOpen || !mounted) return null;

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Scan Seller Shop QR Code"
      data-photo-overlay="true"
      data-keep-dark="true"
      className="fixed inset-0 z-[120] flex flex-col bg-[#050A14] text-white select-none"
      style={{
        paddingTop: "env(safe-area-inset-top, 0px)",
        paddingBottom: "env(safe-area-inset-bottom, 0px)",
        color: "#FFFFFF",
      }}
    >
      {/* Hidden canvas for jsQR frame decoding & hidden file input for Gallery QR upload */}
      <canvas ref={canvasRef} className="hidden" aria-hidden="true" />
      <input
        ref={fileInputRef}
        type="file"
        accept="image/*"
        onChange={handleGalleryUpload}
        className="hidden"
      />

      {/* Top Header Bar */}
      <div className="relative z-20 flex items-center justify-between px-4 py-3.5 bg-gradient-to-b from-black/85 via-black/55 to-transparent">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1A63F5] text-white shadow-[0_4px_14px_rgba(26,99,245,0.45)]">
            <Store className="h-4 w-4 text-white" />
          </div>
          <div className="min-w-0">
            <h2
              style={{ color: "#FFFFFF" }}
              className="text-sm font-black tracking-tight text-white truncate"
            >
              Scan Seller Shop QR
            </h2>
            <p
              style={{ color: "#CBD5E1" }}
              className="text-[11px] font-medium text-slate-300 truncate"
            >
              Enter shop directly &amp; buy authentic products
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {torchSupported && (
            <button
              type="button"
              onClick={toggleTorch}
              aria-label={torchOn ? "Turn off flashlight" : "Turn on flashlight"}
              className={`flex h-9 w-9 items-center justify-center rounded-full border transition-all active:scale-90 cursor-pointer ${
                torchOn
                  ? "bg-amber-400 border-amber-300 text-black"
                  : "bg-white/15 border-white/25 text-white hover:bg-white/25"
              }`}
            >
              {torchOn ? <FlashlightOff className="h-4 w-4" /> : <Flashlight className="h-4 w-4" />}
            </button>
          )}
          <button
            type="button"
            onClick={handleSwitchCamera}
            aria-label="Switch camera"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 active:scale-90 transition-all cursor-pointer"
          >
            <SwitchCamera className="h-4 w-4 text-white" />
          </button>
          <button
            type="button"
            onClick={handleClose}
            aria-label="Close QR Scanner"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/15 border border-white/25 text-white hover:bg-white/25 active:scale-90 transition-all cursor-pointer"
          >
            <X className="h-5 w-5 text-white" />
          </button>
        </div>
      </div>

      {/* Camera Live Viewport & Viewfinder */}
      <div className="relative flex-1 overflow-hidden flex items-center justify-center bg-[#060D1A]">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className="absolute inset-0 h-full w-full object-cover"
        />

        {/* Soft vignette mask */}
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_center,transparent_36%,rgba(3,7,18,0.78)_78%)]"
        />

        {/* Centered Scanning Frame */}
        <div className="relative z-10 flex flex-col items-center px-6 w-full max-w-sm">
          <div
            className={`relative h-64 w-64 sm:h-72 sm:w-72 rounded-3xl transition-all duration-300 ${
              status === "success"
                ? "ring-4 ring-emerald-400 bg-emerald-500/15"
                : status === "error"
                  ? "ring-2 ring-rose-400/90 bg-rose-500/10"
                  : "ring-1 ring-white/25"
            }`}
          >
            {/* 4 Corner Scanner Brackets */}
            <span
              className={`absolute -top-0.5 -left-0.5 h-10 w-10 rounded-tl-3xl border-t-4 border-l-4 ${
                status === "success" ? "border-emerald-400" : "border-[#38BDF8]"
              }`}
            />
            <span
              className={`absolute -top-0.5 -right-0.5 h-10 w-10 rounded-tr-3xl border-t-4 border-r-4 ${
                status === "success" ? "border-emerald-400" : "border-[#38BDF8]"
              }`}
            />
            <span
              className={`absolute -bottom-0.5 -left-0.5 h-10 w-10 rounded-bl-3xl border-b-4 border-l-4 ${
                status === "success" ? "border-emerald-400" : "border-[#38BDF8]"
              }`}
            />
            <span
              className={`absolute -bottom-0.5 -right-0.5 h-10 w-10 rounded-br-3xl border-b-4 border-r-4 ${
                status === "success" ? "border-emerald-400" : "border-[#38BDF8]"
              }`}
            />

            {/* Animated Laser Sweep while actively scanning */}
            {(status === "scanning" || status === "starting") && (
              <div
                aria-hidden="true"
                className="absolute inset-x-4 h-[2.5px] rounded-full bg-gradient-to-r from-transparent via-[#38BDF8] to-transparent shadow-[0_0_16px_#38BDF8]"
                style={{
                  animation: "zebQrLaser 2.2s ease-in-out infinite",
                }}
              />
            )}

            {/* Center Status Icon Overlay */}
            {(status === "starting" || status === "resolving" || isDecodingImage) && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-black/45 backdrop-blur-[2px]">
                <Loader2 className="h-9 w-9 animate-spin text-[#38BDF8]" />
                <span
                  style={{ color: "#FFFFFF" }}
                  className="mt-2.5 text-xs font-bold text-white"
                >
                  {status === "starting" ? "Starting Camera..." : "Verifying Shop..."}
                </span>
              </div>
            )}

            {status === "success" && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-emerald-950/75 backdrop-blur-sm px-4 text-center">
                <CheckCircle2 className="h-12 w-12 text-emerald-400 animate-bounce" />
                <p
                  style={{ color: "#FFFFFF" }}
                  className="mt-2 text-sm font-black text-white"
                >
                  {foundShopName || "Entering Seller Shop..."}
                </p>
              </div>
            )}

            {(status === "error" || status === "permission_denied") && (
              <div className="absolute inset-0 flex flex-col items-center justify-center rounded-3xl bg-black/75 backdrop-blur-sm px-4 text-center">
                <AlertCircle className="h-9 w-9 text-amber-400" />
                <p
                  style={{ color: "#F8FAFC" }}
                  className="mt-2.5 text-xs font-semibold leading-relaxed text-slate-100"
                >
                  {statusMessage}
                </p>
                <div className="mt-4 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={handleRetryScan}
                    className="inline-flex items-center gap-1.5 rounded-full bg-[#1A63F5] px-4 py-2 text-xs font-black text-white shadow-md active:scale-95 cursor-pointer"
                  >
                    <RefreshCw className="h-3.5 w-3.5 text-white" />
                    <span style={{ color: "#FFFFFF" }}>Try Again</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    className="inline-flex items-center gap-1.5 rounded-full bg-white/15 border border-white/30 px-3.5 py-2 text-xs font-bold text-white active:scale-95 cursor-pointer"
                  >
                    <ImagePlus className="h-3.5 w-3.5 text-white" />
                    <span style={{ color: "#FFFFFF" }}>Gallery</span>
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Live Helper Pill */}
          <div className="mt-5 rounded-full bg-black/65 border border-white/15 px-4 py-2 backdrop-blur-md text-center">
            <p
              style={{ color: "#F8FAFC" }}
              className="text-xs font-semibold text-slate-100"
            >
              {status === "error" || status === "permission_denied"
                ? "You can also upload a QR screenshot or type shop code below"
                : statusMessage}
            </p>
          </div>
        </div>
      </div>

      {/* Bottom Action Bar: Gallery QR Upload + Manual Shop Code */}
      <div className="relative z-20 bg-[#0B1220]/95 border-t border-white/10 px-4 pt-3 pb-4 space-y-3">
        {showManualInput && (
          <form onSubmit={handleManualSubmit} className="flex items-center gap-2 max-w-md mx-auto">
            <input
              type="text"
              value={manualCode}
              onChange={(e) => setManualCode(e.target.value)}
              placeholder="Paste shop URL or enter shop slug..."
              className="flex-1 h-10 rounded-xl bg-white/10 border border-white/20 px-3 text-xs font-semibold text-white placeholder:text-slate-400 outline-none focus:border-[#38BDF8]"
              style={{ color: "#FFFFFF" }}
            />
            <button
              type="submit"
              className="inline-flex h-10 items-center gap-1 rounded-xl bg-[#1A63F5] px-4 text-xs font-black text-white shadow-md active:scale-95 cursor-pointer shrink-0"
            >
              <span style={{ color: "#FFFFFF" }}>Open</span>
              <ArrowRight className="h-3.5 w-3.5 text-white" />
            </button>
          </form>
        )}

        <div className="flex items-center justify-center gap-2.5 max-w-md mx-auto">
          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            disabled={isDecodingImage}
            className="flex-1 inline-flex h-11 items-center justify-center gap-2 rounded-2xl bg-white/10 border border-white/20 px-3 text-xs font-bold text-white hover:bg-white/15 active:scale-95 transition-all cursor-pointer"
          >
            <ImagePlus className="h-4 w-4 text-[#38BDF8]" />
            <span style={{ color: "#FFFFFF" }}>Upload QR Photo</span>
          </button>

          <button
            type="button"
            onClick={() => setShowManualInput((prev) => !prev)}
            className={`flex-1 inline-flex h-11 items-center justify-center gap-2 rounded-2xl border px-3 text-xs font-bold active:scale-95 transition-all cursor-pointer ${
              showManualInput
                ? "bg-[#1A63F5] border-[#38BDF8] text-white"
                : "bg-white/10 border-white/20 text-white hover:bg-white/15"
            }`}
          >
            <Keyboard className="h-4 w-4 text-[#38BDF8]" />
            <span style={{ color: "#FFFFFF" }}>Enter Shop Code</span>
          </button>
        </div>
      </div>

      <style jsx>{`
        @keyframes zebQrLaser {
          0%, 100% {
            top: 12%;
            opacity: 0.85;
          }
          50% {
            top: 86%;
            opacity: 1;
          }
        }
      `}</style>
    </div>,
    document.body
  );
}
