import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabaseServer";
import { getCachedOrFetch } from "@/lib/cacheHelper";

export const dynamic = "force-dynamic";

export async function GET() {
  try {
    const payload = await getCachedOrFetch(
      "notifications:latest_broadcast:v1",
      async () => {
        const { data: setting } = await supabaseServer
          .from("store_settings")
          .select("value")
          .eq("key", "broadcast_messages")
          .maybeSingle();

        const messages = Array.isArray(setting?.value) ? setting.value : [];
        const latest = messages.length > 0 ? messages[0] : null;
        return { latest, total: messages.length };
      },
      90
    );

    return NextResponse.json(
      {
        success: true,
        latest: payload.latest,
        total: payload.total,
      },
      {
        headers: {
          "Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
          "CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
          "Vercel-CDN-Cache-Control": "public, s-maxage=120, stale-while-revalidate=300",
        },
      }
    );
  } catch (err: any) {
    return NextResponse.json(
      { success: false, error: err?.message || "Failed to fetch latest notification" },
      { status: 500 }
    );
  }
}
