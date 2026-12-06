import type {
  Item,
  ItemFlag,
  ItemStatus,
  Series,
} from "./schema";

const STOPWORDS = new Set([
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
]);

const MS_PER_DAY = 86_400_000;

export type MatchResult =
  | { kind: "match"; item: Item }
  | { kind: "ambiguous"; candidates: Item[] }
  | { kind: "none" };

export interface AgendaEntry {
  id: string;
  meetingId: string;
  meetingTitle: string;
  type: "action" | "deferred";
  text: string;
  owner: string | null;
  dueDate: string | null;
  firstSeenDate: string;
  ageDays: number;
  flags: ItemFlag[];
}

export interface CompletedEntry {
  id: string;
  meetingId: string;
  meetingTitle: string;
  meetingDate: string;
  type: "action" | "deferred";
  text: string;
  owner: string | null;
  dueDate: string | null;
}

export type CarryError = {
  code: "ITEM_NOT_FOUND";
  message: string;
};

export type CarryResult<T> =
  | { ok: true; value: T }
  | { ok: false; error: CarryError };

export function normalizeForMatch(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, " ")
    .trim()
    .split(/\s+/)
    .filter((word) => word.length > 0 && !STOPWORDS.has(word))
    .join(" ");
}

function significantWords(normalizedText: string): string[] {
  return normalizedText.split(/\s+/).filter((word) => word.length >= 4);
}

export function similarity(a: string, b: string): number {
  const wordsA = significantWords(normalizeForMatch(a));
  const wordsB = significantWords(normalizeForMatch(b));

  if (wordsA.length === 0 || wordsB.length === 0) {
    return 0;
  }

  const [shorter, longer] =
    wordsA.length <= wordsB.length ? [wordsA, wordsB] : [wordsB, wordsA];
  const longerSet = new Set(longer);

  let matches = 0;
  for (const word of shorter) {
    if (longerSet.has(word)) {
      matches += 1;
    }
  }

  return matches / shorter.length;
}

function sameOwner(a?: string | null, b?: string | null): boolean {
  const normA = a?.trim().toLowerCase() || null;
  const normB = b?.trim().toLowerCase() || null;
  return normA === normB;
}

export function matchItem(
  newItem: Pick<Item, "text" | "owner">,
  openItems: Item[]
): MatchResult {
  const candidates = openItems.filter(
    (candidate) =>
      sameOwner(newItem.owner, candidate.owner) &&
      similarity(newItem.text, candidate.text) >= 0.6
  );

  if (candidates.length === 1) {
    return { kind: "match", item: candidates[0] };
  }
  if (candidates.length >= 2) {
    return { kind: "ambiguous", candidates };
  }
  return { kind: "none" };
}

function parseUtcDateMs(dateStr: string): number | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dateStr);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return Date.UTC(year, month - 1, day);
}

function daysBetween(fromDate: string, toDate: string): number {
  const fromMs = parseUtcDateMs(fromDate);
  const toMs = parseUtcDateMs(toDate);
  if (fromMs === null || toMs === null) return 0;
  return Math.max(0, Math.round((toMs - fromMs) / MS_PER_DAY));
}

function isCarryEligible(item: Item): item is Item & {
  type: "action" | "deferred";
} {
  return (
    item.status === "open" &&
    (item.type === "action" || item.type === "deferred")
  );
}

export function applyCarryMatching(
  series: Series,
  meetingId: string,
  newItems: Item[]
): Item[] {
  const earlierOpenItems = series.meetings
    .filter((m) => m.id !== meetingId)
    .flatMap((m) => m.items)
    .filter(isCarryEligible);

  return newItems.map((item) => {
    if (item.type !== "action" && item.type !== "deferred") {
      return item;
    }

    const match = matchItem(item, earlierOpenItems);
    if (match.kind === "match") {
      return {
        ...item,
        firstSeenMeetingId: match.item.firstSeenMeetingId,
      };
    }
    if (match.kind === "ambiguous") {
      const flags: ItemFlag[] = item.flags.includes("ambiguous_match")
        ? item.flags
        : [...item.flags, "ambiguous_match"];
      return { ...item, flags };
    }
    return item;
  });
}

export function buildAgenda(series: Series): AgendaEntry[] {
  if (series.meetings.length === 0) {
    return [];
  }

  const sortedMeetings = [...series.meetings].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const latestMeeting = sortedMeetings[sortedMeetings.length - 1];
  const meetingById = new Map(sortedMeetings.map((m) => [m.id, m]));

  const entries: AgendaEntry[] = [];

  for (const meeting of sortedMeetings) {
    for (const item of meeting.items) {
      if (!isCarryEligible(item)) {
        continue;
      }

      const firstMeeting = meetingById.get(item.firstSeenMeetingId) ?? meeting;
      const firstSeenDate = firstMeeting.date;
      const ageDays = daysBetween(firstSeenDate, latestMeeting.date);
      const isFromEarlierMeeting =
        firstMeeting.id !== latestMeeting.id ||
        firstSeenDate < latestMeeting.date;

      const flags: ItemFlag[] =
        isFromEarlierMeeting && !item.flags.includes("carried")
          ? [...item.flags, "carried"]
          : [...item.flags];

      entries.push({
        id: item.id,
        meetingId: meeting.id,
        meetingTitle: meeting.title,
        type: item.type,
        text: item.text,
        owner: item.owner ?? null,
        dueDate: item.dueDate ?? null,
        firstSeenDate,
        ageDays,
        flags,
      });
    }
  }

  return entries.sort((a, b) => a.firstSeenDate.localeCompare(b.firstSeenDate));
}

export function setItemStatus(
  series: Series,
  itemId: string,
  status: ItemStatus
): CarryResult<Series> {
  let found = false;

  const updatedMeetings = series.meetings.map((meeting) => ({
    ...meeting,
    items: meeting.items.map((item) => {
      if (item.id === itemId) {
        found = true;
        return { ...item, status };
      }
      return item;
    }),
  }));

  if (!found) {
    return {
      ok: false,
      error: {
        code: "ITEM_NOT_FOUND",
        message: `Item "${itemId}" was not found in this series.`,
      },
    };
  }

  return {
    ok: true,
    value: {
      ...series,
      meetings: updatedMeetings,
    },
  };
}

export function markDone(series: Series, itemId: string): CarryResult<Series> {
  return setItemStatus(series, itemId, "done");
}

export function buildCompleted(series: Series): CompletedEntry[] {
  const entries: CompletedEntry[] = [];

  for (const meeting of series.meetings) {
    for (const item of meeting.items) {
      if (
        item.status !== "done" ||
        (item.type !== "action" && item.type !== "deferred")
      ) {
        continue;
      }

      entries.push({
        id: item.id,
        meetingId: meeting.id,
        meetingTitle: meeting.title,
        meetingDate: meeting.date,
        type: item.type,
        text: item.text,
        owner: item.owner ?? null,
        dueDate: item.dueDate ?? null,
      });
    }
  }

  return entries.sort((a, b) => b.meetingDate.localeCompare(a.meetingDate));
}
