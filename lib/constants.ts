/** Maximum allowed raw transcript length in characters (200k). */
export const MAX_TRANSCRIPT_CHARS = 200_000;

/** Minimum fraction of smaller significant-word set required for item matching and verification. */
export const WORD_OVERLAP_THRESHOLD = 0.6;

/** Per-attempt Groq HTTP timeout (ms), bounded to fit two attempts inside the 55s deadline. */
export const GROQ_TIMEOUT_MS = 25_000;

/** Gemini briefing HTTP timeout (ms), keeping the briefing route well under 60s. */
export const GEMINI_TIMEOUT_MS = 30_000;

/** Overall extraction time budget (ms) before Vercel Hobby's 60s function limit. */
export const EXTRACTION_DEADLINE_MS = 55_000;

/** Minimum remaining budget (ms) required to attempt a second Groq extraction call. */
export const MIN_RETRY_REMAINING_MS = 25_000;
