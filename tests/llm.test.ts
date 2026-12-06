import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractJson, generateGeminiText } from "../lib/llm";

describe("lib/llm", () => {
  const originalGroqKey = process.env.GROQ_API_KEY;
  const originalGeminiKey = process.env.GEMINI_API_KEY;
  const mockFetch = vi.fn();

  beforeEach(() => {
    vi.stubGlobal("fetch", mockFetch);
    mockFetch.mockReset();
    process.env.GROQ_API_KEY = "test-groq-key";
    process.env.GEMINI_API_KEY = "test-gemini-key";
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalGroqKey !== undefined) {
      process.env.GROQ_API_KEY = originalGroqKey;
    } else {
      delete process.env.GROQ_API_KEY;
    }
    if (originalGeminiKey !== undefined) {
      process.env.GEMINI_API_KEY = originalGeminiKey;
    } else {
      delete process.env.GEMINI_API_KEY;
    }
  });

  it("extractJson returns content on 200 OK", async () => {
    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          choices: [{ message: { content: '{"items":[]}' } }],
        }),
        { status: 200 }
      )
    );

    const res = await extractJson("prompt");
    expect(res).toEqual({ ok: true, value: '{"items":[]}' });
  });

  it("extractJson handles 429 rate limits and 500 server errors", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    mockFetch.mockResolvedValueOnce(new Response("", { status: 429 }));
    const rateLimited = await extractJson("prompt");
    expect(rateLimited).toEqual({
      ok: false,
      error: "Rate limited, try again shortly.",
    });

    mockFetch.mockResolvedValueOnce(new Response("", { status: 500 }));
    const serverErr = await extractJson("prompt");
    expect(serverErr).toEqual({
      ok: false,
      error: "Extraction request failed. Please try again.",
    });

    errSpy.mockRestore();
  });

  it("extractJson handles AbortError timeouts and empty/invalid response payloads", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    mockFetch.mockRejectedValueOnce(abortError);
    const timedOut = await extractJson("prompt");
    expect(timedOut).toEqual({
      ok: false,
      error: "Extraction took too long. Please try again.",
    });

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ choices: [] }), { status: 200 })
    );
    const empty = await extractJson("prompt");
    expect(empty).toEqual({
      ok: false,
      error: "Extraction returned an empty response.",
    });

    errSpy.mockRestore();
  });

  it("generateGeminiText handles 200 OK, 429, AbortError, and empty content", async () => {
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    mockFetch.mockResolvedValueOnce(
      new Response(
        JSON.stringify({
          candidates: [{ content: { parts: [{ text: "Briefing prose." }] } }],
        }),
        { status: 200 }
      )
    );
    expect(await generateGeminiText("prompt")).toEqual({
      ok: true,
      value: "Briefing prose.",
    });

    mockFetch.mockResolvedValueOnce(new Response("", { status: 429 }));
    expect(await generateGeminiText("prompt")).toEqual({
      ok: false,
      error: "Rate limited, try again shortly.",
    });

    const abortError = new Error("Aborted");
    abortError.name = "AbortError";
    mockFetch.mockRejectedValueOnce(abortError);
    expect(await generateGeminiText("prompt")).toEqual({
      ok: false,
      error: "Briefing generation took too long. Please try again.",
    });

    mockFetch.mockResolvedValueOnce(
      new Response(JSON.stringify({ candidates: [] }), { status: 200 })
    );
    expect(await generateGeminiText("prompt")).toEqual({
      ok: false,
      error: "Briefing generation returned an empty response.",
    });

    errSpy.mockRestore();
  });

  it("extractJson returns clean error when GROQ_API_KEY is missing and never logs keys", async () => {
    delete process.env.GROQ_API_KEY;
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});

    const res = await extractJson("prompt");
    expect(res).toEqual({
      ok: false,
      error: "Extraction service is not configured.",
    });
    expect(mockFetch).not.toHaveBeenCalled();
    expect(errSpy).toHaveBeenCalledWith("[extract] groq_unknown_error");
    const logged = errSpy.mock.calls.flat().join(" ");
    expect(logged).not.toContain("test-groq-key");

    errSpy.mockRestore();
  });
});
