"use client";

import { useState } from "react";
import { Button } from "./Button";

interface BriefingResponse {
  briefing?: string;
  source?: "ai" | "deterministic";
  fallbackReason?: string;
  error?: string;
}

export function CatchMeUp({
  seriesId,
  canUseAi = false,
}: {
  seriesId: string;
  canUseAi?: boolean;
}) {
  const [open, setOpen] = useState(false);
  const [loadingMode, setLoadingMode] = useState<"deterministic" | "ai" | null>(
    null
  );
  const [briefing, setBriefing] = useState<string | null>(null);
  const [source, setSource] = useState<"ai" | "deterministic" | null>(null);
  const [fallbackReason, setFallbackReason] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function fetchBriefing(mode: "deterministic" | "ai") {
    if (loadingMode !== null) return;

    setOpen(true);
    setLoadingMode(mode);
    setError(null);
    setFallbackReason(null);

    try {
      const response = await fetch(
        `/api/series/${seriesId}/briefing?mode=${mode}`
      );
      const data = (await response.json()) as BriefingResponse;

      if (!response.ok || typeof data.briefing !== "string") {
        setError(data.error ?? "Could not load briefing.");
        return;
      }

      setBriefing(data.briefing);
      setSource(data.source ?? "deterministic");
      setFallbackReason(data.fallbackReason ?? null);
    } catch {
      setError("Network error while loading briefing.");
    } finally {
      setLoadingMode(null);
    }
  }

  const isLoading = loadingMode !== null;
  const paragraphs = briefing ? briefing.split(/\n\n+/).filter(Boolean) : [];

  return (
    <section
      aria-label="Catch me up"
      className="space-y-4 rounded-lg border border-mocha/40 bg-cocoa p-5 text-cloud"
    >
      <div className="flex flex-wrap items-center gap-3">
        <Button
          type="button"
          variant="primary"
          loading={loadingMode === "deterministic"}
          loadingLabel="Writing…"
          disabled={isLoading}
          onClick={() => fetchBriefing("deterministic")}
          className="focus-visible:!ring-offset-cocoa"
        >
          Catch me up
        </Button>

        {open && canUseAi && (
          <Button
            type="button"
            variant="secondary"
            loading={loadingMode === "ai"}
            loadingLabel="Writing…"
            disabled={isLoading}
            onClick={() => fetchBriefing("ai")}
            className="focus-visible:!ring-offset-cocoa"
          >
            Write with AI
          </Button>
        )}
      </div>

      {open && (
        <div className="space-y-3 border-t border-mocha/40 pt-4">
          {error && (
            <p role="alert" className="text-sm text-sky">
              {error}
            </p>
          )}

          {isLoading && !briefing && (
            <p className="text-[15px] text-cloud/90">Writing…</p>
          )}

          {paragraphs.length > 0 && (
            <div className="space-y-3">
              {paragraphs.map((para, index) => (
                <p
                  key={index}
                  className="break-words text-[15px] leading-relaxed text-cloud"
                >
                  {para}
                </p>
              ))}
            </div>
          )}

          {source && (
            <div className="space-y-1 border-t border-mocha/40 pt-3 text-xs text-cloud/90">
              <p>
                {source === "ai"
                  ? "Written by Gemini"
                  : "Built from the series record"}
              </p>
              {fallbackReason && (
                <p className="text-cloud">
                  AI version unavailable, showing the standard briefing.
                </p>
              )}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
