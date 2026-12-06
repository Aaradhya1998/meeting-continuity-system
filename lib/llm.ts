import { z } from "zod";
import { GEMINI_TIMEOUT_MS, GROQ_TIMEOUT_MS } from "./constants";

// Check Groq's current model list before the demo.
const GROQ_MODEL = "openai/gpt-oss-20b";
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";

// Checked against Google's current model list on 2026-12-06; recheck before the demo, since Google retires models.
const GEMINI_MODEL = "gemini-3.5-flash-lite";

const GroqResponseSchema = z.object({
  choices: z
    .array(
      z.object({
        message: z.object({ content: z.unknown().optional() }).optional(),
      })
    )
    .optional(),
});

const GeminiResponseSchema = z.object({
  candidates: z
    .array(
      z.object({
        content: z
          .object({
            parts: z
              .array(z.object({ text: z.unknown().optional() }))
              .optional(),
          })
          .optional(),
      })
    )
    .optional(),
});

export type LlmResult =
  | { ok: true; value: string }
  | { ok: false; error: string };

export async function extractJson(
  prompt: string,
  timeoutMs: number = GROQ_TIMEOUT_MS
): Promise<LlmResult> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    console.error("[extract] groq_unknown_error");
    return {
      ok: false,
      error: "Extraction service is not configured.",
    };
  }

  const effectiveTimeoutMs = Math.max(
    1,
    Math.min(GROQ_TIMEOUT_MS, timeoutMs)
  );
  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), effectiveTimeoutMs);

  try {
    const response = await fetch(GROQ_ENDPOINT, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: GROQ_MODEL,
        temperature: 0,
        max_completion_tokens: 4096,
        reasoning_effort: "low",
        response_format: { type: "json_object" },
        messages: [
          {
            role: "user",
            content: prompt,
          },
        ],
      }),
      signal: controller.signal,
    });

    if (response.status === 429) {
      console.error("[extract] groq_http_429");
      return {
        ok: false,
        error: "Rate limited, try again shortly.",
      };
    }

    if (!response.ok) {
      console.error(`[extract] groq_http_${response.status}`);
      return {
        ok: false,
        error: "Extraction request failed. Please try again.",
      };
    }

    const parsed = GroqResponseSchema.safeParse(await response.json());
    const content = parsed.success
      ? parsed.data.choices?.[0]?.message?.content
      : undefined;

    if (typeof content !== "string" || content.trim().length === 0) {
      console.error("[extract] empty_content");
      return {
        ok: false,
        error: "Extraction returned an empty response.",
      };
    }

    return { ok: true, value: content };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "AbortError" || err.message.toLowerCase().includes("abort"))
    ) {
      console.error("[extract] groq_timeout");
      return {
        ok: false,
        error: "Extraction took too long. Please try again.",
      };
    }
    if (err instanceof TypeError) {
      console.error("[extract] groq_network_error");
    } else {
      console.error("[extract] groq_unknown_error");
    }
    return {
      ok: false,
      error: "Extraction request failed. Please try again.",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}

export async function generateGeminiText(prompt: string): Promise<LlmResult> {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey) {
    console.error("[briefing] gemini_config_missing");
    return {
      ok: false,
      error: "Briefing AI service is not configured.",
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), GEMINI_TIMEOUT_MS);

  try {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`;
    const response = await fetch(endpoint, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-goog-api-key": apiKey,
      },
      body: JSON.stringify({
        contents: [
          {
            parts: [{ text: prompt }],
          },
        ],
        generationConfig: {
          temperature: 0.2,
        },
      }),
      signal: controller.signal,
    });

    if (response.status === 429) {
      console.error("[briefing] gemini_http_429");
      return {
        ok: false,
        error: "Rate limited, try again shortly.",
      };
    }

    if (!response.ok) {
      console.error(`[briefing] gemini_http_${response.status}`);
      return {
        ok: false,
        error: "Briefing generation failed. Please try again.",
      };
    }

    const parsed = GeminiResponseSchema.safeParse(await response.json());
    const text = parsed.success
      ? parsed.data.candidates?.[0]?.content?.parts?.[0]?.text
      : undefined;

    if (typeof text !== "string" || text.trim().length === 0) {
      console.error("[briefing] gemini_empty_content");
      return {
        ok: false,
        error: "Briefing generation returned an empty response.",
      };
    }

    return { ok: true, value: text };
  } catch (err) {
    if (
      err instanceof Error &&
      (err.name === "AbortError" || err.message.toLowerCase().includes("abort"))
    ) {
      console.error("[briefing] gemini_timeout");
      return {
        ok: false,
        error: "Briefing generation took too long. Please try again.",
      };
    }
    if (err instanceof TypeError) {
      console.error("[briefing] gemini_network_error");
    } else {
      console.error("[briefing] gemini_unknown_error");
    }
    return {
      ok: false,
      error: "Briefing generation failed. Please try again.",
    };
  } finally {
    clearTimeout(timeoutId);
  }
}
