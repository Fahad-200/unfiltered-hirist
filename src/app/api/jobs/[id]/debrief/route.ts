import { getDebrief, JobNotFoundError } from "@/lib/debrief";

export async function GET(
  _request: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const { id } = await params;
  const jobId = Number(id);
  if (!Number.isInteger(jobId) || jobId <= 0) {
    return Response.json({ error: "Invalid job id." }, { status: 400 });
  }
  try {
    const debrief = await getDebrief(jobId);
    return Response.json(debrief);
  } catch (error) {
    if (error instanceof JobNotFoundError) {
      return Response.json({ error: error.message }, { status: 404 });
    }
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not load the debrief." },
      { status: 502 },
    );
  }
}
