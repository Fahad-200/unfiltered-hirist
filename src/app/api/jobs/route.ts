import type { NextRequest } from "next/server";
import { listJobCards } from "@/lib/debrief";

export async function GET(request: NextRequest) {
  const query = request.nextUrl.searchParams.get("q") ?? "";
  try {
    const jobs = await listJobCards(query);
    return Response.json({ jobs, query });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not load jobs." },
      { status: 502 },
    );
  }
}
