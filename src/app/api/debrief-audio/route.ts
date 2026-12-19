import { createHash } from "node:crypto";

const MAX_TEXT_LENGTH = 2000;
const CACHE_TTL_MS = 5 * 60 * 1000;
const MAX_CACHE_ENTRIES = 64;
const REQUEST_TIMEOUT_MS = 45_000;
const DEFAULT_VOICE_ID = "21m00Tcm4TlvDq8ikWAM";
const DEFAULT_MODEL_ID = "eleven_flash_v2_5";

interface AudioValue {
  audio: Buffer;
  contentType: string;
  voiceId: string;
  modelId: string;
}

interface CacheEntry {
  value: AudioValue;
  expiresAt: number;
}

const audioCache = new Map<string, CacheEntry>();
const audioInflight = new Map<string, Promise<AudioValue>>();

function pruneCache(): void {
  if (audioCache.size <= MAX_CACHE_ENTRIES) return;
  const oldest = [...audioCache.entries()]
    .sort((a, b) => a[1].expiresAt - b[1].expiresAt)
    .slice(0, audioCache.size - MAX_CACHE_ENTRIES);
  for (const [key] of oldest) audioCache.delete(key);
}

function audioHeaders(value: AudioValue, cacheState: "HIT" | "MISS"): Record<string, string> {
  return {
    "Content-Type": value.contentType,
    "Content-Length": String(value.audio.length),
    "Cache-Control": "public, max-age=300",
    "X-Voice-Provider": "elevenlabs",
    "X-Voice-Model": value.modelId,
    "X-Audio-Cache": cacheState,
  };
}

async function fetchElevenLabsAudio(options: {
  apiKey: string;
  voiceId: string;
  modelId: string;
  text: string;
}): Promise<AudioValue> {
  const url = `https://api.elevenlabs.io/v1/text-to-speech/${encodeURIComponent(
    options.voiceId,
  )}?output_format=mp3_44100_128`;

  const response = await fetch(url, {
    method: "POST",
    headers: {
      "xi-api-key": options.apiKey,
      "Content-Type": "application/json",
      Accept: "audio/mpeg",
    },
    body: JSON.stringify({
      text: options.text,
      model_id: options.modelId,
      voice_settings: {
        stability: 0.45,
        similarity_boost: 0.8,
        style: 0.35,
      },
    }),
    cache: "no-store",
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  });

  if (!response.ok) {
    let detail = "";
    try {
      detail = (await response.text()).replace(/\s+/g, " ").trim().slice(0, 300);
    } catch {
      detail = "";
    }
    throw new Error(`ElevenLabs returned ${response.status}${detail ? `: ${detail}` : "."}`);
  }

  const audio = Buffer.from(await response.arrayBuffer());
  if (audio.length === 0) {
    throw new Error("ElevenLabs returned empty audio.");
  }
  const contentType = response.headers.get("content-type")?.split(";")[0]?.trim() || "audio/mpeg";
  return { audio, contentType, voiceId: options.voiceId, modelId: options.modelId };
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

  const rawText = (body as Record<string, unknown>).text;
  if (typeof rawText !== "string") {
    return Response.json({ error: "text must be a string." }, { status: 400 });
  }
  const text = rawText.replace(/\s+/g, " ").trim();
  if (!text) {
    return Response.json({ error: "text must not be empty." }, { status: 400 });
  }
  if (text.length > MAX_TEXT_LENGTH) {
    return Response.json(
      { error: `text must be at most ${MAX_TEXT_LENGTH} characters.` },
      { status: 400 },
    );
  }

  const apiKey = process.env.ELEVENLABS_API_KEY?.trim();
  if (!apiKey) {
    return Response.json(
      { error: "Voice is not configured: ELEVENLABS_API_KEY is missing." },
      { status: 503 },
    );
  }
  const voiceId = process.env.ELEVENLABS_VOICE_ID?.trim() || DEFAULT_VOICE_ID;
  const modelId = process.env.ELEVENLABS_MODEL_ID?.trim() || DEFAULT_MODEL_ID;
  const cacheKey = createHash("sha256").update(`${voiceId}|${modelId}|${text}`).digest("hex");

  const cached = audioCache.get(cacheKey);
  if (cached) {
    if (cached.expiresAt > Date.now()) {
      return new Response(new Uint8Array(cached.value.audio), {
        headers: audioHeaders(cached.value, "HIT"),
      });
    }
    audioCache.delete(cacheKey);
  }

  let pending = audioInflight.get(cacheKey);
  const coalesced = Boolean(pending);
  if (!pending) {
    pending = fetchElevenLabsAudio({ apiKey, voiceId, modelId, text })
      .then((value) => {
        audioCache.set(cacheKey, { value, expiresAt: Date.now() + CACHE_TTL_MS });
        pruneCache();
        return value;
      })
      .finally(() => {
        audioInflight.delete(cacheKey);
      });
    audioInflight.set(cacheKey, pending);
  }

  try {
    const value = await pending;
    return new Response(new Uint8Array(value.audio), {
      headers: audioHeaders(value, coalesced ? "HIT" : "MISS"),
    });
  } catch (error) {
    return Response.json(
      { error: error instanceof Error ? error.message : "Could not generate voice audio." },
      { status: 502 },
    );
  }
}
