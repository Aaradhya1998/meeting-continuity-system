import { buildAgenda } from "./carry";
import { findReversals, normalizeForReconcile } from "./reconcile";
import type { Item, ItemFlag, ItemStatus, Series } from "./schema";

const REVIEWABLE_FLAGS = new Set<ItemFlag>([
  "needs_owner",
  "no_due_date",
  "unclear",
  "unverified",
  "ambiguous_match",
]);

export interface BriefingDecision {
  text: string;
  meetingTitle: string;
  meetingDate: string;
  restatedCount?: number;
}

export interface BriefingSupersededDecision {
  text: string;
  meetingTitle: string;
  supersededByText: string;
  supersededByMeetingTitle: string;
}

export interface BriefingOpenItem {
  text: string;
  type: "action" | "deferred";
  owner: string | null;
  dueDate: string | null;
  ageDays: number;
  flags: ItemFlag[];
  status: ItemStatus;
  meetingCount: number;
}

export interface BriefingFacts {
  seriesName: string;
  meetingCount: number;
  latestMeeting: { title: string; date: string } | null;
  decisions: BriefingDecision[];
  supersededDecisions: BriefingSupersededDecision[];
  openItems: BriefingOpenItem[];
  flagsToReview: number;
}

function decisionNormKey(text: string): string {
  const norm = normalizeForReconcile(text);
  return `${norm.subjectTokens.join(" ")}|${norm.valueTokens.join(" ")}`;
}

function openItemGroupKey(
  text: string,
  owner: string | null,
  type: "action" | "deferred"
): string {
  const norm = normalizeForReconcile(text);
  const normOwner = (owner ?? "").trim().toLowerCase();
  const ownerParts = new Set(normOwner.split(/\s+/).filter(Boolean));
  const filteredSubject = norm.subjectTokens.filter((t) => !ownerParts.has(t));
  return `${type}|${normOwner}|${filteredSubject.join(" ")}|${norm.valueTokens.join(" ")}`;
}

export function buildBriefingFacts(series: Series): BriefingFacts {
  const sortedMeetings = [...series.meetings].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const latest =
    sortedMeetings.length > 0
      ? sortedMeetings[sortedMeetings.length - 1]
      : null;

  const itemLookup = new Map<string, { item: Item; meetingTitle: string }>();
  for (const meeting of sortedMeetings) {
    for (const item of meeting.items) {
      itemLookup.set(item.id, { item, meetingTitle: meeting.title });
    }
  }

  // Map earlier decision IDs flagged by findReversals to their latest superseding decision.
  const reversalMap = new Map<
    string,
    { byText: string; byMeetingTitle: string; byMeetingDate: string }
  >();
  const reversalsResult = findReversals(series);
  if (reversalsResult.ok) {
    for (const rev of reversalsResult.value) {
      const existing = reversalMap.get(rev.earlierItemId);
      if (!existing || rev.laterMeetingDate > existing.byMeetingDate) {
        reversalMap.set(rev.earlierItemId, {
          byText: rev.laterText,
          byMeetingTitle: rev.laterMeetingTitle,
          byMeetingDate: rev.laterMeetingDate,
        });
      }
    }
  }

  const rawDecisions: Array<{
    text: string;
    meetingId: string;
    meetingTitle: string;
    meetingDate: string;
  }> = [];
  const supersededDecisions: BriefingSupersededDecision[] = [];

  for (let i = sortedMeetings.length - 1; i >= 0; i -= 1) {
    const meeting = sortedMeetings[i];
    for (const item of meeting.items) {
      if (item.type !== "decision") {
        continue;
      }

      if (item.supersededBy) {
        const replacement = itemLookup.get(item.supersededBy);
        supersededDecisions.push({
          text: item.text,
          meetingTitle: meeting.title,
          supersededByText: replacement?.item.text ?? "a later decision",
          supersededByMeetingTitle:
            replacement?.meetingTitle ?? "a later meeting",
        });
      } else {
        const rev = reversalMap.get(item.id);
        if (rev) {
          supersededDecisions.push({
            text: item.text,
            meetingTitle: meeting.title,
            supersededByText: rev.byText,
            supersededByMeetingTitle: rev.byMeetingTitle,
          });
        } else {
          rawDecisions.push({
            text: item.text,
            meetingId: meeting.id,
            meetingTitle: meeting.title,
            meetingDate: meeting.date,
          });
        }
      }
    }
  }

  // Deduplicate repeated current decisions across meetings, keeping the most recent.
  const decisionGroups = new Map<
    string,
    { latest: BriefingDecision; meetingIds: Set<string> }
  >();
  for (const dec of rawDecisions) {
    const key = decisionNormKey(dec.text);
    const existing = decisionGroups.get(key);
    if (!existing) {
      decisionGroups.set(key, {
        latest: {
          text: dec.text,
          meetingTitle: dec.meetingTitle,
          meetingDate: dec.meetingDate,
        },
        meetingIds: new Set([dec.meetingId]),
      });
    } else {
      existing.meetingIds.add(dec.meetingId);
    }
  }

  const decisions: BriefingDecision[] = Array.from(decisionGroups.values()).map(
    ({ latest: dec, meetingIds }) =>
      meetingIds.size > 1
        ? { ...dec, restatedCount: meetingIds.size }
        : dec
  );

  // Group duplicate open items by normalized text + owner, keeping oldest age and meeting count.
  const agendaEntries = buildAgenda(series);
  const openGroups = new Map<
    string,
    {
      item: BriefingOpenItem;
      meetingIds: Set<string>;
      flagSet: Set<ItemFlag>;
    }
  >();

  for (const entry of agendaEntries) {
    const key = openItemGroupKey(entry.text, entry.owner, entry.type);
    const existing = openGroups.get(key);
    if (!existing) {
      openGroups.set(key, {
        item: {
          text: entry.text,
          type: entry.type,
          owner: entry.owner,
          dueDate: entry.dueDate,
          ageDays: entry.ageDays,
          flags: [...entry.flags],
          status: "open",
          meetingCount: 1,
        },
        meetingIds: new Set([entry.meetingId]),
        flagSet: new Set(entry.flags),
      });
    } else {
      existing.meetingIds.add(entry.meetingId);
      if (entry.ageDays > existing.item.ageDays) {
        existing.item.ageDays = entry.ageDays;
      }
      if (!existing.item.dueDate && entry.dueDate) {
        existing.item.dueDate = entry.dueDate;
      }
      for (const f of entry.flags) {
        existing.flagSet.add(f);
      }
      existing.item.flags = Array.from(existing.flagSet);
      existing.item.meetingCount = existing.meetingIds.size;
    }
  }

  const openItems = Array.from(openGroups.values()).map((g) => g.item);

  const flagsToReview = openItems.filter((item) =>
    item.flags.some((flag) => REVIEWABLE_FLAGS.has(flag))
  ).length;

  return {
    seriesName: series.name,
    meetingCount: series.meetings.length,
    latestMeeting: latest
      ? { title: latest.title, date: latest.date }
      : null,
    decisions,
    supersededDecisions,
    openItems,
    flagsToReview,
  };
}
