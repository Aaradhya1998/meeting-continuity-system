import { WORD_OVERLAP_THRESHOLD } from "./constants";
import type { Item, Meeting, Series } from "./schema";

const OPPOSING_SIGNAL_REGEX =
  /\b(back to|reverse|revert|instead of|instead|no longer|not)\b/i;

const COMPLETION_PHRASE_REGEX =
  /\b(sent|done|finished|completed|closed|shipped)\b/i;

const RECONCILE_STOPWORDS = new Set([
  "the",
  "a",
  "an",
  "to",
  "of",
  "by",
  "and",
  "for",
  "in",
  "on",
  "up",
  "is",
  "it",
  "we",
  "be",
  "will",
  "starting",
  "from",
  "until",
  "at",
  "this",
  "that",
  "decided",
  "decide",
]);

const MONTH_NAMES = new Set([
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
]);

const VALUE_NUMBER_WORDS = new Set([
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "monday",
  "tuesday",
  "wednesday",
  "thursday",
  "friday",
  "saturday",
  "sunday",
  "morning",
  "afternoon",
  "evening",
  "night",
]);

const ORDINAL_OR_NUMBER_REGEX = /^\d+(?:st|nd|rd|th)?$/;

export interface NormalizedReconcileTokens {
  subjectTokens: string[];
  valueTokens: string[];
}

export interface ReversalCandidate {
  earlierItemId: string;
  earlierMeetingId: string;
  earlierMeetingTitle: string;
  earlierMeetingDate: string;
  earlierText: string;
  earlierSourceLines: number[];
  laterItemId: string;
  laterMeetingId: string;
  laterMeetingTitle: string;
  laterMeetingDate: string;
  laterText: string;
  laterSourceLines: number[];
}

export interface ClosureCandidate {
  itemId: string;
  itemText: string;
  owner: string | null;
  meetingId: string;
  meetingTitle: string;
  meetingDate: string;
  sourceLines: number[];
  byItemId: string;
  byItemText: string;
  byMeetingId: string;
  byMeetingTitle: string;
  byMeetingDate: string;
  bySourceLines: number[];
}

export type ReconcileErrorCode = "INVALID_INPUT" | "ITEM_NOT_FOUND";

export type ReconcileError = {
  code: ReconcileErrorCode;
  message: string;
};

export type ReconcileResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: ReconcileError };

export interface ConfirmReconcileInput {
  kind: "reversal" | "closure";
  itemId: string;
  byItemId?: string;
}

export function normalizeForReconcile(text: string): NormalizedReconcileTokens {
  const unifiedDashes = text
    .toLowerCase()
    .replace(/[\u2010\u2011\u2012\u2013\u2212]/g, "-");

  const rawTokens = unifiedDashes
    .split(/[^a-z0-9]+/)
    .filter(Boolean);

  const subjectTokens: string[] = [];
  const valueTokens: string[] = [];

  for (const raw of rawTokens) {
    if (ORDINAL_OR_NUMBER_REGEX.test(raw)) {
      continue;
    }
    if (RECONCILE_STOPWORDS.has(raw) || MONTH_NAMES.has(raw)) {
      continue;
    }

    const stemmed =
      raw.length > 4 && raw.endsWith("s") ? raw.slice(0, -1) : raw;

    if (VALUE_NUMBER_WORDS.has(stemmed)) {
      valueTokens.push(stemmed);
      continue;
    }

    // Keep "week" (value marker) in subjectTokens so sprint-length phrases share
    // the unit context while number words (e.g. "three" vs "two") capture the value.
    if (stemmed === "week") {
      valueTokens.push(stemmed);
    }

    subjectTokens.push(stemmed);
  }

  return { subjectTokens, valueTokens };
}

function significantSubjectWords(tokens: string[]): string[] {
  return Array.from(new Set(tokens.filter((w) => w.length >= 4)));
}

function subjectOverlapRatio(sigA: string[], sigB: string[]): number {
  if (sigA.length === 0 || sigB.length === 0) {
    return 0;
  }

  const [smaller, larger] =
    sigA.length <= sigB.length ? [sigA, sigB] : [sigB, sigA];
  const largerSet = new Set(larger);

  let shared = 0;
  for (const token of smaller) {
    if (largerSet.has(token)) {
      shared += 1;
    }
  }

  return shared / smaller.length;
}

function valuesDiffer(valuesA: string[], valuesB: string[]): boolean {
  const setA = new Set(valuesA);
  const setB = new Set(valuesB);
  if (setA.size !== setB.size) {
    return true;
  }
  for (const val of setA) {
    if (!setB.has(val)) {
      return true;
    }
  }
  return false;
}

function hasOpposingSignal(text: string): boolean {
  return OPPOSING_SIGNAL_REGEX.test(text);
}

function hasCompletionPhrase(text: string): boolean {
  return COMPLETION_PHRASE_REGEX.test(text);
}

function normalizeOwner(owner?: string | null): string | null {
  const trimmed = owner?.trim().toLowerCase();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

function ownerMatchesForClosure(
  earlierOwner: string | undefined,
  laterItem: Item,
  laterMeeting: Meeting
): boolean {
  const normEarlier = normalizeOwner(earlierOwner);
  const normLater = normalizeOwner(laterItem.owner);

  if (normEarlier === null) {
    return normLater === null;
  }

  if (normLater !== null) {
    return normEarlier === normLater;
  }

  const citedText = laterItem.sourceLines
    .map(
      (lineNum) =>
        laterMeeting.transcriptLines.find((l) => l.line === lineNum)?.text ?? ""
    )
    .join(" ");
  const combined = `${laterItem.text} ${citedText}`.toLowerCase();
  const escaped = normEarlier.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
  return new RegExp(`\\b${escaped}\\b`, "i").test(combined);
}

export function findReversals(
  series: Series
): ReconcileResult<ReversalCandidate[]> {
  const sortedMeetings = [...series.meetings].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const decisionCache = new Map<
    string,
    {
      sigWords: string[];
      valueTokens: string[];
      signal: boolean;
    }
  >();
  function getDecisionFeatures(item: Item) {
    const cached = decisionCache.get(item.id);
    if (cached) return cached;
    const norm = normalizeForReconcile(item.text);
    const entry = {
      sigWords: significantSubjectWords(norm.subjectTokens),
      valueTokens: norm.valueTokens,
      signal: hasOpposingSignal(item.text),
    };
    decisionCache.set(item.id, entry);
    return entry;
  }

  const candidates: ReversalCandidate[] = [];

  for (let laterIdx = 1; laterIdx < sortedMeetings.length; laterIdx += 1) {
    const laterMeeting = sortedMeetings[laterIdx];
    const laterDecisions = laterMeeting.items.filter(
      (item) => item.type === "decision"
    );

    for (const laterDecision of laterDecisions) {
      const laterFeatures = getDecisionFeatures(laterDecision);

      for (let earlierIdx = 0; earlierIdx < laterIdx; earlierIdx += 1) {
        const earlierMeeting = sortedMeetings[earlierIdx];
        if (earlierMeeting.date >= laterMeeting.date) {
          continue;
        }

        const earlierDecisions = earlierMeeting.items.filter(
          (item) => item.type === "decision" && !item.supersededBy
        );

        for (const earlierDecision of earlierDecisions) {
          const earlierFeatures = getDecisionFeatures(earlierDecision);

          const overlap = subjectOverlapRatio(
            earlierFeatures.sigWords,
            laterFeatures.sigWords
          );
          if (overlap < WORD_OVERLAP_THRESHOLD) {
            continue;
          }

          const hasValueDiff = valuesDiffer(
            earlierFeatures.valueTokens,
            laterFeatures.valueTokens
          );
          // Opposing words only count when the two decisions state different values.
          const hasOpposingDiff =
            hasValueDiff && earlierFeatures.signal !== laterFeatures.signal;

          if (!hasValueDiff && !hasOpposingDiff) {
            continue;
          }

          candidates.push({
            earlierItemId: earlierDecision.id,
            earlierMeetingId: earlierMeeting.id,
            earlierMeetingTitle: earlierMeeting.title,
            earlierMeetingDate: earlierMeeting.date,
            earlierText: earlierDecision.text,
            earlierSourceLines: earlierDecision.sourceLines,
            laterItemId: laterDecision.id,
            laterMeetingId: laterMeeting.id,
            laterMeetingTitle: laterMeeting.title,
            laterMeetingDate: laterMeeting.date,
            laterText: laterDecision.text,
            laterSourceLines: laterDecision.sourceLines,
          });
        }
      }
    }
  }

  return { ok: true, value: candidates };
}

export function findSuggestedClosures(
  series: Series
): ReconcileResult<ClosureCandidate[]> {
  const sortedMeetings = [...series.meetings].sort((a, b) =>
    a.date.localeCompare(b.date)
  );

  const closureCache = new Map<
    string,
    { sigWords: string[]; hasCompletion: boolean }
  >();
  function getLaterFeatures(item: Item) {
    const cached = closureCache.get(item.id);
    if (cached) return cached;
    const hasCompletion = hasCompletionPhrase(item.text);
    const sigWords = hasCompletion
      ? significantSubjectWords(normalizeForReconcile(item.text).subjectTokens)
      : [];
    const entry = { sigWords, hasCompletion };
    closureCache.set(item.id, entry);
    return entry;
  }

  const candidates: ClosureCandidate[] = [];

  for (let earlierIdx = 0; earlierIdx < sortedMeetings.length; earlierIdx += 1) {
    const earlierMeeting = sortedMeetings[earlierIdx];
    const openActions = earlierMeeting.items.filter(
      (item) => item.type === "action" && item.status === "open"
    );

    for (const openAction of openActions) {
      const openSigWords = significantSubjectWords(
        normalizeForReconcile(openAction.text).subjectTokens
      );

      for (
        let laterIdx = earlierIdx + 1;
        laterIdx < sortedMeetings.length;
        laterIdx += 1
      ) {
        const laterMeeting = sortedMeetings[laterIdx];
        const laterCandidates = laterMeeting.items.filter(
          (item) => item.type === "action" || item.type === "decision"
        );

        for (const laterItem of laterCandidates) {
          const laterFeatures = getLaterFeatures(laterItem);
          if (!laterFeatures.hasCompletion) {
            continue;
          }
          if (!ownerMatchesForClosure(openAction.owner, laterItem, laterMeeting)) {
            continue;
          }

          const sim = subjectOverlapRatio(openSigWords, laterFeatures.sigWords);
          if (sim >= WORD_OVERLAP_THRESHOLD) {
            candidates.push({
              itemId: openAction.id,
              itemText: openAction.text,
              owner: openAction.owner ?? null,
              meetingId: earlierMeeting.id,
              meetingTitle: earlierMeeting.title,
              meetingDate: earlierMeeting.date,
              sourceLines: openAction.sourceLines,
              byItemId: laterItem.id,
              byItemText: laterItem.text,
              byMeetingId: laterMeeting.id,
              byMeetingTitle: laterMeeting.title,
              byMeetingDate: laterMeeting.date,
              bySourceLines: laterItem.sourceLines,
            });
          }
        }
      }
    }
  }

  return { ok: true, value: candidates };
}

function findItemWithMeeting(
  series: Series,
  itemId: string
): { item: Item; meeting: Meeting } | null {
  for (const meeting of series.meetings) {
    const item = meeting.items.find((entry) => entry.id === itemId);
    if (item) {
      return { item, meeting };
    }
  }
  return null;
}

export function applyReconciliation(
  series: Series,
  input: ConfirmReconcileInput
): ReconcileResult<Series> {
  const target = findItemWithMeeting(series, input.itemId);
  if (!target) {
    return {
      ok: false,
      error: {
        code: "ITEM_NOT_FOUND",
        message: `Item "${input.itemId}" was not found.`,
      },
    };
  }

  if (input.kind === "reversal") {
    if (!input.byItemId) {
      return {
        ok: false,
        error: {
          code: "INVALID_INPUT",
          message: "byItemId is required to confirm a reversal.",
        },
      };
    }

    const byTarget = findItemWithMeeting(series, input.byItemId);
    if (!byTarget) {
      return {
        ok: false,
        error: {
          code: "ITEM_NOT_FOUND",
          message: `Superseding item "${input.byItemId}" was not found.`,
        },
      };
    }

    const updatedMeetings = series.meetings.map((meeting) => ({
      ...meeting,
      items: meeting.items.map((item) =>
        item.id === input.itemId
          ? {
              ...item,
              supersededBy: byTarget.item.id,
              supersededMeetingId: byTarget.meeting.id,
            }
          : item
      ),
    }));

    return { ok: true, value: { ...series, meetings: updatedMeetings } };
  }

  let suggestedDoneBy = target.item.suggestedDoneBy;
  if (input.byItemId) {
    const byTarget = findItemWithMeeting(series, input.byItemId);
    if (!byTarget) {
      return {
        ok: false,
        error: {
          code: "ITEM_NOT_FOUND",
          message: `Closure source item "${input.byItemId}" was not found.`,
        },
      };
    }
    suggestedDoneBy = {
      meetingId: byTarget.meeting.id,
      sourceLines: byTarget.item.sourceLines,
    };
  }

  const updatedMeetings = series.meetings.map((meeting) => ({
    ...meeting,
    items: meeting.items.map((item) =>
      item.id === input.itemId
        ? {
            ...item,
            status: "done" as const,
            ...(suggestedDoneBy ? { suggestedDoneBy } : {}),
          }
        : item
    ),
  }));

  return { ok: true, value: { ...series, meetings: updatedMeetings } };
}
