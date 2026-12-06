import { describe, expect, it } from "vitest";
import { MAX_TRANSCRIPT_CHARS, normalizeTranscript } from "../lib/text";

describe("normalizeTranscript", () => {
  it("strips control characters while keeping tabs and newlines", () => {
    const input = "Alice:\tHello\x00\x07\x1F\x7F\nBob:\tHi there";
    const result = normalizeTranscript(input);

    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toEqual([
      { line: 1, text: "Alice:\tHello" },
      { line: 2, text: "Bob:\tHi there" },
    ]);
  });

  it("starts line numbering at 1", () => {
    const result = normalizeTranscript("Line one\nLine two\nLine three");
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.map((entry) => entry.line)).toEqual([1, 2, 3]);
  });

  it("normalizes CRLF line endings cleanly", () => {
    const result = normalizeTranscript("First\r\nSecond");
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value).toEqual([
      { line: 1, text: "First" },
      { line: 2, text: "Second" },
    ]);
  });

  it("rejects input exceeding 200,000 characters", () => {
    const oversized = "a".repeat(MAX_TRANSCRIPT_CHARS + 1);
    const result = normalizeTranscript(oversized);

    expect(result.ok).toBe(false);
    if (result.ok) return;

    expect(result.error.code).toBe("TRANSCRIPT_TOO_LARGE");
  });
});
