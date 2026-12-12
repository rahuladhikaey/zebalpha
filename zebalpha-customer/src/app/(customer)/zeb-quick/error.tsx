"use client";

import Link from "next/link";

export default function ZebQuickError({
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div className="min-h-[60vh] flex flex-col items-center justify-center px-6 text-center bg-white">
      <h2 className="text-base font-black text-[#231814]">Something went wrong loading Zebquick</h2>
      <p className="mt-1 text-xs text-slate-500">Tap retry to reload this screen.</p>
      <div className="mt-4 flex gap-2.5">
        <button
          type="button"
          onClick={() => reset()}
          data-photo-overlay="true"
          style={{ backgroundColor: "#FC5C2A", color: "#FFFFFF" }}
          className="rounded-xl hover:bg-[#E54816] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
        >
          Retry
        </button>
        <Link
          href="/zeb-quick"
          className="rounded-xl border border-[#FFD6B8] bg-[#FFF7EC] px-4 py-2 text-xs font-extrabold text-[#C2410C]"
        >
          Zebquick Home
        </Link>
      </div>
    </div>
  );
}
