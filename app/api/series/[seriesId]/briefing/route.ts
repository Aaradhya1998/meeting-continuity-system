import { NextResponse } from "next/server";
import { can } from "@/lib/access";
import {
  buildGeminiPrompt,
  renderDeterministicBriefing,
  validateBriefingOutput,
} from "@/lib/briefing";
import { buildBriefingFacts } from "@/lib/briefing-facts";
import {
  BRIEFING_RATE_LIMIT_MAX,
  BRIEFING_RATE_LIMIT_WINDOW_MS,
} from "@/lib/constants";
import { generateGeminiText } from "@/lib/llm";
import { checkRateLimit, hashRateLimitKey } from "@/lib/rate-limit";
import { requireSeriesAccess } from "@/lib/route-guard";
import { jsonError } from "../../../_helpers";

// 60 seconds is the Vercel Hobby plan limit and may be raised on higher plans.
export const maxDuration = 60;

export async function GET(
  request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const rawMode = new URL(request.url).searchParams.get("mode");
  if (rawMode !== null && rawMode !== "deterministic" && rawMode !== "ai") {
    return jsonError(400, "Query parameter mode must be deterministic or ai.");
  }
  const mode = rawMode ?? "deterministic";

  const guard = await requireSeriesAccess(seriesId, "view");
  if (!guard.ok) {
    return guard.response;
  }
  const access = guard.access;

  const facts = buildBriefingFacts(access.series);
  const deterministicText = renderDeterministicBriefing(facts);

  if (mode === "deterministic") {
    return NextResponse.json({
      briefing: deterministicText,
      source: "deterministic" as const,
    });
  }

  if (!can(access.role, "use_ai")) {
    return NextResponse.json({
      briefing: deterministicText,
      source: "deterministic" as const,
      fallbackReason: "ai_not_permitted",
    });
  }

  const rateLimit = checkRateLimit(
    `briefing:${hashRateLimitKey(access.email)}`,
    BRIEFING_RATE_LIMIT_MAX,
    BRIEFING_RATE_LIMIT_WINDOW_MS
  );
  if (!rateLimit.ok) {
    return NextResponse.json(
      { error: "Too many AI briefing requests. Please try again later." },
      {
        status: 429,
        headers: { "Retry-After": String(rateLimit.retryAfterSeconds) },
      }
    );
  }

  const prompt = buildGeminiPrompt(facts);
  const aiResult = await generateGeminiText(prompt);
  if (!aiResult.ok) {
    return NextResponse.json({
      briefing: deterministicText,
      source: "deterministic" as const,
      fallbackReason: "llm_unavailable",
    });
  }

  const validated = validateBriefingOutput(aiResult.value, facts);
  if (!validated.ok) {
    return NextResponse.json({
      briefing: deterministicText,
      source: "deterministic" as const,
      fallbackReason: "validation_failed",
    });
  }

  return NextResponse.json({
    briefing: validated.value,
    source: "ai" as const,
  });
}
