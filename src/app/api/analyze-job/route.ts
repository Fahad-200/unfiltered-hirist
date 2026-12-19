import { analyzeJob } from "@/lib/analyze";
import { JobNotFoundError } from "@/lib/debrief";
import { parseUserProfile } from "@/lib/profile";

function parseJobId(value: unknown): number | null {
  if (typeof value === "number") {
    return Number.isInteger(value) && value > 0 ? value : null;
  }
  if (typeof value === "string" && value.trim() !== "") {
    const parsed = Number(value.trim());
    return Number.isInteger(parsed) && parsed > 0 ? parsed : null;
  }
  return null;
}

export async function POST(request: Request) {
  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return Response.json({ error: "Invalid JSON body." }, { status: 400 });
  }
  if (!body || typeof body !== "object" || Array.isArray(body)) {
    return Response.json({ error: "Request body must be a JSON object." }, { status: 400 });
  }
  const record = body as Record<string, unknown>;

  const jobId = parseJobId(record.jobId);
  if (jobId === null) {
    return Response.json({ error: "jobId must be a positive integer." }, { status: 400 });
  }

  const parsedProfile = parseUserProfile(record.userProfile);
  if (!parsedProfile.ok) {
    return Response.json({ error: parsedProfile.error }, { status: 400 });
  }

  try {
    const analysis = await analyzeJob(jobId, parsedProfile.profile);
    return Response.json(analysis, { headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    if (error instanceof JobNotFoundError) {
      return Response.json({ error: error.message }, { status: 404 });
    }
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not analyze this job." },
      { status: 502 },
    );
  }
}
