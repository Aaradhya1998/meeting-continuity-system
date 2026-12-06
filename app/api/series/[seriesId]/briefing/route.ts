import { NextResponse } from "next/server";
import {
  buildGeminiPrompt,
  renderDeterministicBriefing,
  validateBriefingOutput,
} from "@/lib/briefing";
import { buildBriefingFacts } from "@/lib/briefing-facts";
import { generateGeminiText } from "@/lib/llm";
import { getSeries } from "@/lib/store";
import {
  jsonError,
  storeErrorResponse,
  validateIdParam,
} from "../../../_helpers";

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

  const seriesResult = await getSeries(seriesId);
  if (!seriesResult.ok) {
    return storeErrorResponse(seriesResult.error);
  }

  const facts = buildBriefingFacts(seriesResult.value);
  const deterministicText = renderDeterministicBriefing(facts);

  if (mode === "deterministic") {
    return NextResponse.json({
      briefing: deterministicText,
      source: "deterministic" as const,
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
