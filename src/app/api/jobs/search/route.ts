import type { NextRequest } from "next/server";
import { searchNormalizedJobs } from "@/lib/jobSearch";

export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  const q = (params.get("q") ?? "").trim();
  const city = (params.get("city") ?? "").trim();
  const featuredParam = params.get("featured");
  const featured = featuredParam === "1" || featuredParam === "true";

  const limitParam = params.get("limit");
  let limit: number | undefined;
  if (limitParam !== null && limitParam.trim() !== "") {
    const parsed = Number(limitParam);
    if (!Number.isFinite(parsed)) {
      return Response.json({ error: "limit must be a number." }, { status: 400 });
    }
    limit = parsed;
  }

  try {
    const jobs = await searchNormalizedJobs({
      q,
      city: city || null,
      featured,
      limit,
    });
    return Response.json({ jobs, count: jobs.length, query: q, featured });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not search jobs." },
      { status: 502 },
    );
  }
}
