"use client";

import { useEffect, useRef, useState } from "react";
import { AudioLines, Loader2, Pause, Play, RotateCcw } from "lucide-react";
import type { VoiceBriefing as VoiceBriefingResult } from "@/lib/types";

type Phase = "idle" | "loading" | "playing" | "paused" | "done" | "error";
type Provider = "elevenlabs" | "browser" | null;
type Source = "none" | "audio" | "synth";

const BAR_HEIGHTS = [
  0.35, 0.62, 0.45, 0.86, 0.52, 0.7, 0.4, 0.95, 0.56, 0.74, 0.44, 0.66, 0.9, 0.48,
  0.72, 0.38, 0.88, 0.54, 0.68, 0.42, 0.8, 0.36,
];

function canSpeak(): boolean {
  return (
    typeof window !== "undefined" &&
    "speechSynthesis" in window &&
    typeof SpeechSynthesisUtterance !== "undefined"
  );
}

export default function VoiceBriefing({ jobId }: { jobId: number }) {
  const [phase, setPhase] = useState<Phase>("idle");
  const [provider, setProvider] = useState<Provider>(null);
  const [script, setScript] = useState<string | null>(null);
  const [scriptSource, setScriptSource] = useState<VoiceBriefingResult["scriptSource"] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);

  const mountedRef = useRef(true);
  const runIdRef = useRef(0);
  const sourceRef = useRef<Source>("none");
  const audioRef = useRef<HTMLAudioElement | null>(null);

  useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
      runIdRef.current += 1;
      const audio = audioRef.current;
      if (audio) {
        audio.onended = null;
        audio.pause();
      }
      audioRef.current = null;
      if (sourceRef.current === "synth" && canSpeak()) {
        window.speechSynthesis.cancel();
      }
      sourceRef.current = "none";
    };
  }, []);

  const releaseAudio = () => {
    const audio = audioRef.current;
    if (audio) {
      audio.onended = null;
      audio.pause();
    }
    audioRef.current = null;
    if (sourceRef.current === "audio") sourceRef.current = "none";
  };

  const stopCurrent = () => {
    releaseAudio();
    if (sourceRef.current === "synth" && canSpeak()) {
      window.speechSynthesis.cancel();
    }
    sourceRef.current = "none";
  };

  const startBrowserVoice = (runId: number, reason: string, text: string) => {
    if (!mountedRef.current || runIdRef.current !== runId) return;
    if (!canSpeak()) {
      setProvider(null);
      setError(`${reason} This browser has no speech fallback.`);
      setPhase("error");
      return;
    }
    const synth = window.speechSynthesis;
    synth.cancel();

    const utterance = new SpeechSynthesisUtterance(text);
    utterance.rate = 1;
    utterance.pitch = 0.92;
    const voices = synth.getVoices();
    const preferred =
      voices.find((voice) => voice.lang === "en-IN") ??
      voices.find((voice) => voice.lang.startsWith("en-GB")) ??
      voices.find((voice) => voice.lang.startsWith("en"));
    if (preferred) utterance.voice = preferred;

    utterance.onend = () => {
      if (!mountedRef.current || runIdRef.current !== runId) return;
      setPhase("done");
    };
    utterance.onerror = () => {
      if (!mountedRef.current || runIdRef.current !== runId) return;
      sourceRef.current = "none";
      setProvider(null);
      setError(`${reason} Browser speech also failed.`);
      setPhase("error");
    };

    sourceRef.current = "synth";
    setProvider("browser");
    setFallbackReason(reason);
    setError(null);
    setPhase("playing");
    synth.speak(utterance);
  };

  const startFlow = async () => {
    const runId = runIdRef.current + 1;
    runIdRef.current = runId;
    stopCurrent();
    setError(null);
    setFallbackReason(null);
    setProvider(null);
    setScript(null);
    setScriptSource(null);
    setPhase("loading");

    try {
      const response = await fetch("/api/voice", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ jobId }),
      });
      const data = (await response.json().catch(() => null)) as
        | (Partial<VoiceBriefingResult> & { error?: string })
        | null;
      if (!response.ok) {
        throw new Error(data?.error ?? `Voice request failed (${response.status}).`);
      }
      if (!data?.script?.trim()) throw new Error("The voice service returned no script.");
      if (!mountedRef.current || runIdRef.current !== runId) return;
      setScript(data.script);
      setScriptSource(data.scriptSource ?? null);
      if (!data.audio || data.voiceProvider !== "elevenlabs") {
        startBrowserVoice(runId, data.ttsError ?? "ElevenLabs is unavailable", data.script);
        return;
      }

      const audio = new Audio(data.audio);
      audio.preload = "auto";
      audioRef.current = audio;
      audio.onended = () => {
        if (!mountedRef.current || runIdRef.current !== runId) return;
        setPhase("done");
      };
      sourceRef.current = "audio";

      try {
        await audio.play();
      } catch {
        if (runIdRef.current === runId) {
          releaseAudio();
          startBrowserVoice(runId, "ElevenLabs audio could not play here", data.script);
        }
        return;
      }
      if (!mountedRef.current || runIdRef.current !== runId) {
        audio.pause();
        return;
      }
      setProvider("elevenlabs");
      setPhase("playing");
    } catch (err) {
      if (!mountedRef.current || runIdRef.current !== runId) return;
      setError(err instanceof Error ? err.message : "Voice request failed.");
      setPhase("error");
    }
  };

  const handleClick = async () => {
    if (phase === "loading") return;

    if (phase === "playing") {
      if (sourceRef.current === "audio") {
        audioRef.current?.pause();
      } else if (sourceRef.current === "synth" && canSpeak()) {
        window.speechSynthesis.pause();
      }
      setPhase("paused");
      return;
    }

    if (phase === "paused") {
      if (sourceRef.current === "audio" && audioRef.current) {
        try {
          await audioRef.current.play();
          if (mountedRef.current) {
            setError(null);
            setPhase("playing");
          }
        } catch {
          if (mountedRef.current) {
            setError("The browser blocked playback. Press Resume to try again.");
          }
        }
      } else if (sourceRef.current === "synth" && canSpeak()) {
        window.speechSynthesis.resume();
        setPhase("playing");
      }
      return;
    }

    if (phase === "done") {
      if (sourceRef.current === "audio" && audioRef.current) {
        const audio = audioRef.current;
        try {
          audio.currentTime = 0;
          await audio.play();
          if (mountedRef.current) setPhase("playing");
        } catch {
          const runId = runIdRef.current + 1;
          runIdRef.current = runId;
          releaseAudio();
          if (script) startBrowserVoice(runId, "Audio could not be replayed", script);
        }
        return;
      }
      const runId = runIdRef.current + 1;
      runIdRef.current = runId;
      stopCurrent();
      if (script) startBrowserVoice(runId, fallbackReason ?? "Browser voice fallback", script);
      else await startFlow();
      return;
    }

    await startFlow();
  };

  const isPlaying = phase === "playing";
  const label =
    phase === "loading"
      ? "Voicing the debrief…"
      : phase === "playing"
        ? "Pause"
        : phase === "paused"
          ? "Resume"
          : phase === "done"
            ? "Play again"
            : phase === "error"
              ? "Try again"
              : "Play the 25-second debrief";
  const Icon =
    phase === "loading"
      ? Loader2
      : phase === "playing"
        ? Pause
        : phase === "done" || phase === "error"
          ? RotateCcw
          : Play;
  const providerNote =
    provider === "elevenlabs"
      ? "Voice · ElevenLabs Flash v2.5"
      : provider === "browser"
        ? "Voice · browser fallback"
        : "Script · Divyam · Voice · ElevenLabs";

  return (
    <section
      aria-labelledby="voice-briefing-heading"
      className="relative overflow-hidden rounded-2xl border border-signal/40 bg-linear-to-br from-panel-2 via-panel to-ink p-6 sm:p-8"
    >
      <div className="flex flex-col gap-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="max-w-xl">
          <p className="flex items-center gap-2 font-mono text-[11px] uppercase tracking-[0.2em] text-signal">
            <AudioLines className="h-3.5 w-3.5" aria-hidden />
            The Hiring Room Debrief
          </p>
          <h2
            id="voice-briefing-heading"
            className="mt-2.5 text-2xl font-semibold tracking-tight sm:text-3xl"
          >
            25 seconds. No fluff.
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-dim">
            A voice note from the hiring room — written and spoken from this job&apos;s real
            numbers. Hit play.
          </p>
        </div>

        <div className="flex items-center gap-4 sm:gap-5">
          <div className="hidden h-10 items-center gap-[3px] sm:flex" aria-hidden>
            {BAR_HEIGHTS.map((height, index) => (
              <span
                key={index}
                className={`w-[3px] rounded-full transition-colors ${
                  isPlaying
                    ? "animate-eq bg-signal"
                    : phase === "done"
                      ? "bg-acid/70"
                      : phase === "loading"
                        ? "animate-pulse bg-signal/60"
                        : "bg-paper/25"
                }`}
                style={{
                  height: `${Math.round(height * 100)}%`,
                  animationDelay: isPlaying ? `${(index % 7) * 0.09}s` : undefined,
                }}
              />
            ))}
          </div>
          <button
            type="button"
            onClick={() => {
              void handleClick();
            }}
            disabled={phase === "loading"}
            aria-label={label}
            className="inline-flex w-full items-center justify-center gap-2.5 rounded-full bg-signal px-6 py-3.5 text-sm font-semibold text-ink transition-colors hover:bg-paper focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-paper disabled:cursor-wait disabled:opacity-75 sm:w-auto sm:min-w-[18rem] sm:whitespace-nowrap"
          >
            <Icon className={`h-4 w-4 ${phase === "loading" ? "animate-spin" : ""}`} aria-hidden />
            {label}
          </button>
        </div>
      </div>

      <div className="mt-6 rounded-xl border border-line bg-ink/70 p-5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-mute">The script</p>
          <p className="font-mono text-[10px] uppercase tracking-[0.12em] text-mute">{providerNote}</p>
        </div>

        {phase !== "idle" && script ? (
          <p className="mt-3 text-[15px] leading-relaxed text-paper">&ldquo;{script}&rdquo;</p>
        ) : (
          <p className="mt-3 text-sm leading-relaxed text-dim">
            Tap play. We send this job&apos;s real numbers to Divyam, it writes the 25-second
            brief, and ElevenLabs voices it.
          </p>
        )}
        {scriptSource === "fallback" && (
          <p className="mt-3 text-xs text-mute">Script · local fallback</p>
        )}

        {error && (
          <p role="alert" className="mt-3 text-sm text-amber">
            {error}
          </p>
        )}
        {provider === "browser" && fallbackReason && !error && (
          <p className="mt-3 text-xs leading-relaxed text-mute">
            Browser voice fallback: {fallbackReason.slice(0, 140)}.
          </p>
        )}
      </div>
    </section>
  );
}
