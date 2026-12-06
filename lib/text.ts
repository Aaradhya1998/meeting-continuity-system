import { MAX_TRANSCRIPT_CHARS } from "./constants";
import type { TranscriptLine } from "./schema";

export { MAX_TRANSCRIPT_CHARS };

export type TextError = {
  code: "TRANSCRIPT_TOO_LARGE";
  message: string;
};

export type TextResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: TextError };

const CONTROL_CHARS_EXCEPT_TAB_NEWLINE = /[\x00-\x08\x0B-\x1F\x7F]/g;

export function normalizeTranscript(
  input: string
): TextResult<TranscriptLine[]> {
  if (input.length > MAX_TRANSCRIPT_CHARS) {
    return {
      ok: false,
      error: {
        code: "TRANSCRIPT_TOO_LARGE",
        message: `Transcript exceeds maximum length of ${MAX_TRANSCRIPT_CHARS.toLocaleString()} characters.`,
      },
    };
  }

  const normalizedNewlines = input.replace(/\r\n/g, "\n");
  const cleaned = normalizedNewlines.replace(
    CONTROL_CHARS_EXCEPT_TAB_NEWLINE,
    ""
  );

  if (cleaned.length === 0) {
    return { ok: true, value: [] };
  }

  const lines = cleaned.split("\n").map((text, index) => ({
    line: index + 1,
    text,
  }));

  return { ok: true, value: lines };
}
