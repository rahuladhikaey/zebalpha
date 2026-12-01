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
      <h2 className="text-base font-black text-[#0B1F3A]">Something went wrong loading ZebQuick</h2>
      <p className="mt-1 text-xs text-slate-500">Tap retry to reload this screen.</p>
      <div className="mt-4 flex gap-2.5">
        <button
          type="button"
          onClick={() => reset()}
          data-photo-overlay="true"
          style={{ color: "#FFFFFF" }}
          className="rounded-xl bg-[#1A63F5] hover:bg-[#1552D6] px-4 py-2 text-xs font-extrabold text-white cursor-pointer"
        >
          Retry
        </button>
        <Link
          href="/zeb-quick"
          className="rounded-xl border border-[#BAE6FD] bg-[#F0F9FF] px-4 py-2 text-xs font-extrabold text-[#1D4ED8]"
        >
          ZebQuick Home
        </Link>
      </div>
    </div>
  );
}
