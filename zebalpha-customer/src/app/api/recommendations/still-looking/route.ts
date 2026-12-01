import { NextRequest, NextResponse } from "next/server";
import { getStillLookingClusters } from "@/lib/recommendationEngine";
import { enforceRecommendationRateLimit, resolveVerifiedActor } from "@/lib/recommendationAuth";

export const dynamic = "force-dynamic";

export async function GET(req: NextRequest) {
  try {
    const actor = await resolveVerifiedActor(req);
    const rateLimited = await enforceRecommendationRateLimit("rec:still-looking", actor, 120, 60);
    if (rateLimited) return rateLimited;

    const { searchParams } = new URL(req.url);
    const limit = parseInt(searchParams.get("limit") || "8", 10);
    const recentRaw = searchParams.get("recentIds") || "";
    const recentProductIds = recentRaw
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);

    const result = await getStillLookingClusters({
      userId: actor.userId,
      sessionId: actor.sessionId,
      limit: Number.isFinite(limit) ? limit : 8,
      recentProductIds,
    });

    return NextResponse.json(
      {
        success: true,
        ...result,
      },
      {
        headers: {
          "Cache-Control": "private, max-age=15, stale-while-revalidate=30",
        },
      }
    );
  } catch (err: unknown) {
    console.error("[GET /api/recommendations/still-looking Error]:", err);
    return NextResponse.json(
      {
        success: false,
        clusters: [],
        personalized: false,
      },
      { status: 500 }
    );
  }
}
