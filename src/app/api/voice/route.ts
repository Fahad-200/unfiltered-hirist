import { getDebrief, JobNotFoundError } from "@/lib/debrief";
import { BriefingError, getOrCreateVoiceBriefing } from "@/lib/briefing";

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  const jobId = Number((body as { jobId?: unknown } | null)?.jobId);
  if (!Number.isInteger(jobId) || jobId <= 0) {
    return Response.json({ error: "jobId must be a positive integer." }, { status: 400 });
  }

  try {
    const debrief = await getDebrief(jobId);
    const briefing = await getOrCreateVoiceBriefing(debrief);
    return Response.json(briefing);
  } catch (error) {
    if (error instanceof JobNotFoundError) {
      return Response.json({ error: error.message }, { status: 404 });
    }
    if (error instanceof BriefingError) {
      return Response.json({ error: error.message }, { status: 502 });
    }
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not generate the voice debrief." },
      { status: 502 },
    );
  }
}
