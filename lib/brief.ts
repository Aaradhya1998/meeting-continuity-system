import { buildAgenda, type AgendaEntry } from "./carry";
import type { ItemFlag, Series } from "./schema";

const RESOLVABLE_FLAGS = new Set<ItemFlag>([
  "needs_owner",
  "no_due_date",
  "unclear",
  "unverified",
  "ambiguous_match",
]);

export const BRIEF_FLAG_LABELS: Record<ItemFlag, string> = {
  needs_owner: "Needs owner",
  no_due_date: "No due date",
  unclear: "Unclear",
  unverified: "Unverified",
  carried: "Carried",
  ambiguous_match: "Ambiguous match",
};

export interface BriefDecision {
  id: string;
  text: string;
  meetingId: string;
  meetingTitle: string;
  meetingDate: string;
  sourceLines: number[];
}

export interface BriefFlagEntry extends AgendaEntry {
  flagLabels: string[];
}

export interface Brief {
  asOfDate: string | null;
  reason?: "no_meetings";
  recentDecisions: BriefDecision[];
  openActions: AgendaEntry[];
  overdue: AgendaEntry[];
  flagsToResolve: BriefFlagEntry[];
}

export function buildBrief(series: Series, asOfDate?: string): Brief {
  if (series.meetings.length === 0) {
    return {
      asOfDate: asOfDate ?? null,
      reason: "no_meetings",
      recentDecisions: [],
      openActions: [],
      overdue: [],
      flagsToResolve: [],
    };
  }

  const sortedMeetings = [...series.meetings].sort((a, b) =>
    a.date.localeCompare(b.date)
  );
  const resolvedAsOfDate =
    asOfDate ?? sortedMeetings[sortedMeetings.length - 1].date;

  const recentMeetings = sortedMeetings.slice(-2).reverse();
  const recentDecisions: BriefDecision[] = [];

  for (const meeting of recentMeetings) {
    for (const item of meeting.items) {
      if (item.type !== "decision") {
        continue;
      }
      recentDecisions.push({
        id: item.id,
        text: item.text,
        meetingId: meeting.id,
        meetingTitle: meeting.title,
        meetingDate: meeting.date,
        sourceLines: item.sourceLines,
      });
    }
  }

  const agendaEntries = buildAgenda(series, sortedMeetings);
  const openActions: AgendaEntry[] = [];
  const overdue: AgendaEntry[] = [];
  const flagsToResolve: BriefFlagEntry[] = [];

  for (const entry of agendaEntries) {
    if (entry.type === "action") {
      openActions.push(entry);
      if (entry.dueDate !== null && entry.dueDate < resolvedAsOfDate) {
        overdue.push(entry);
      }
    }

    const resolvable = entry.flags.filter((flag) => RESOLVABLE_FLAGS.has(flag));
    if (resolvable.length > 0) {
      flagsToResolve.push({
        ...entry,
        flagLabels: resolvable.map((flag) => BRIEF_FLAG_LABELS[flag]),
      });
    }
  }

  return {
    asOfDate: resolvedAsOfDate,
    recentDecisions,
    openActions,
    overdue,
    flagsToResolve,
  };
}
