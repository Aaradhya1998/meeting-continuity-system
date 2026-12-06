// Check Groq's current model list before the demo.
const GROQ_MODEL = "openai/gpt-oss-20b";
const GROQ_ENDPOINT = "https://api.groq.com/openai/v1/chat/completions";
const REQUEST_TIMEOUT_MS = 60_000;

export type LlmResult =
  | { ok: true; value: string }
  | { ok: false; error: string };

export async function extractJson(prompt: string): Promise<LlmResult> {
  const apiKey = process.env.GROQ_API_KEY?.trim();
  if (!apiKey) {
    console.error("[extract] groq_unknown_error");
    return {
      ok: false,
      error: "Extraction service is not configured.",
    };
  }

  const controller = new AbortController();
  const timeoutId = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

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

    const data = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const content = data?.choices?.[0]?.message?.content;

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
