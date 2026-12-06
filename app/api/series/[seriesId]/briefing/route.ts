import { NextResponse } from "next/server";
import { can } from "@/lib/access";
import { requireAccess } from "@/lib/auth";
import {
  buildGeminiPrompt,
  renderDeterministicBriefing,
  validateBriefingOutput,
} from "@/lib/briefing";
import { buildBriefingFacts } from "@/lib/briefing-facts";
import { generateGeminiText } from "@/lib/llm";
import { jsonError, validateIdParam } from "../../../_helpers";

// 60 seconds is the Vercel Hobby plan limit and may be raised on higher plans.
export const maxDuration = 60;

export async function GET(
  request: Request,
  context: { params: Promise<{ seriesId: string }> }
) {
  const { seriesId } = await context.params;
  const idError = validateIdParam(seriesId, "series ID");
  if (idError) {
    return idError;
  }

  const rawMode = new URL(request.url).searchParams.get("mode");
  if (rawMode !== null && rawMode !== "deterministic" && rawMode !== "ai") {
    return jsonError(400, "Query parameter mode must be deterministic or ai.");
  }
  const mode = rawMode ?? "deterministic";

  const access = await requireAccess(seriesId, "view");
  if (!access.ok) {
    return jsonError(access.status, access.error);
  }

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
