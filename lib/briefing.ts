import type { BriefingFacts } from "./briefing-facts";

export type BriefingValidationResult =
  | { ok: true; value: string }
  | { ok: false; error: string };

const ALLOWED_CAPITALIZED_WORDS = new Set([
  "The",
  "This",
  "That",
  "These",
  "Those",
  "There",
  "They",
  "Their",
  "We",
  "You",
  "It",
  "In",
  "On",
  "At",
  "By",
  "For",
  "From",
  "To",
  "With",
  "As",
  "Of",
  "And",
  "Or",
  "But",
  "If",
  "When",
  "While",
  "Until",
  "Since",
  "After",
  "Before",
  "During",
  "Under",
  "Over",
  "No",
  "None",
  "Not",
  "All",
  "Some",
  "Each",
  "One",
  "Two",
  "Three",
  "Four",
  "Five",
  "Six",
  "Seven",
  "Eight",
  "Nine",
  "Ten",
  "Series",
  "Meeting",
  "Meetings",
  "Decision",
  "Decisions",
  "Action",
  "Actions",
  "Deferred",
  "Open",
  "Item",
  "Items",
  "Owner",
  "Owners",
  "Due",
  "Age",
  "Flag",
  "Flags",
  "Review",
  "Currently",
  "Overall",
  "Additionally",
  "However",
  "Finally",
  "Please",
  "Note",
  "Latest",
  "Recent",
  "Earlier",
  "Superseded",
  "Reversed",
  "Missing",
  "Unassigned",
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
]);

function stripTrailingPeriod(text: string): string {
  return text.trim().replace(/\.+$/, "");
}

export function renderDeterministicBriefing(facts: BriefingFacts): string {
  const paragraphs: string[] = [];

  if (facts.meetingCount === 0 || !facts.latestMeeting) {
    paragraphs.push(
      `The ${facts.seriesName} series currently has 0 recorded meetings.`
    );
  } else {
    const meetingWord = facts.meetingCount === 1 ? "meeting" : "meetings";
    paragraphs.push(
      `The ${facts.seriesName} series covers ${facts.meetingCount} ${meetingWord}, most recently ${facts.latestMeeting.title} on ${facts.latestMeeting.date}.`
    );
  }

  if (facts.decisions.length === 0) {
    paragraphs.push("There are no active decisions recorded in this series.");
  } else {
    const decisionSentences = facts.decisions.map((d) => {
      const restatedPart =
        d.restatedCount && d.restatedCount > 1
          ? `, restated in ${d.restatedCount} meetings`
          : "";
      return `${stripTrailingPeriod(d.text)} (from ${d.meetingTitle} on ${d.meetingDate}${restatedPart})`;
    });
    paragraphs.push(`Current decisions: ${decisionSentences.join("; ")}.`);
  }

  if (facts.supersededDecisions.length === 0) {
    paragraphs.push("No earlier decisions have been superseded.");
  } else {
    const reversalSentences = facts.supersededDecisions.map(
      (s) =>
        `${stripTrailingPeriod(s.text)} from ${s.meetingTitle} was superseded by ${stripTrailingPeriod(s.supersededByText)} in ${s.supersededByMeetingTitle}`
    );
    paragraphs.push(`Superseded decisions: ${reversalSentences.join("; ")}.`);
  }

  if (facts.openItems.length === 0) {
    paragraphs.push("There are no open actions or deferred items.");
  } else {
    const openDescriptions = facts.openItems.map((item) => {
      const ownerPart = item.owner ? `owner ${item.owner}` : "no owner";
      const duePart = item.dueDate ? `, due ${item.dueDate}` : "";
      const ageUnit = item.ageDays === 1 ? "day" : "days";
      const countPart =
        item.meetingCount > 1 ? `, in ${item.meetingCount} meetings` : "";
      return `${stripTrailingPeriod(item.text)} (${item.type}, ${ownerPart}${duePart}, ${item.ageDays} ${ageUnit} old${countPart})`;
    });
    paragraphs.push(
      `Open items from oldest to newest: ${openDescriptions.join("; ")}.`
    );
  }

  if (facts.flagsToReview > 0) {
    const itemWord = facts.flagsToReview === 1 ? "item with" : "items with";
    paragraphs.push(
      `There ${facts.flagsToReview === 1 ? "is" : "are"} ${facts.flagsToReview} open ${itemWord} flags to review before the next meeting.`
    );
  }

  return paragraphs.join("\n\n");
}

export function buildGeminiPrompt(facts: BriefingFacts): string {
  return [
    "Write a short catch-me-up briefing in plain prose using ONLY the facts given below.",
    "",
    "Rules:",
    "- Write in plain prose paragraphs only. Do not use markdown, headings, bold, italics, or bullet points.",
    "- Do not add any names, dates, numbers, or decisions that are not in the facts.",
    "- If a value is null (such as owner or dueDate), say it is missing rather than guessing.",
    "- Keep the briefing under 350 words.",
    "",
    "Facts JSON:",
    JSON.stringify(facts, null, 2),
  ].join("\n");
}

export function validateBriefingOutput(
  text: string,
  facts: BriefingFacts
): BriefingValidationResult {
  const trimmed = text.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: "Briefing output was empty." };
  }

  // Reject markdown headings, formatting markers, bullet lines, or numbered list lines.
  if (
    /^#{1,6}\s/m.test(trimmed) ||
    /[*`]/.test(trimmed) ||
    /^\s*[-*•]\s+/m.test(trimmed) ||
    /^\s*\d+\.\s+/m.test(trimmed)
  ) {
    return { ok: false, error: "Briefing output contained markdown formatting." };
  }

  // Reject HTML tags.
  if (/<\/?[a-zA-Z][^>]*>/.test(trimmed)) {
    return { ok: false, error: "Briefing output contained HTML tags." };
  }

  const factsJson = JSON.stringify(facts);

  // Reject any ISO date not present in facts.
  const isoDates = trimmed.match(/\b\d{4}-\d{2}-\d{2}\b/g) ?? [];
  for (const dateStr of isoDates) {
    if (!factsJson.includes(dateStr)) {
      return {
        ok: false,
        error: "Briefing output contained an ungrounded date.",
      };
    }
  }

  // Reject proper-looking capitalized words not present in facts or allowed English words.
  const factWords = new Set(
    (factsJson.match(/[A-Za-z0-9_-]+/g) ?? []).map((w) => w.toLowerCase())
  );
  const wordRegex = /\b([A-Z][a-z]{2,})\b/g;
  let match: RegExpExecArray | null;
  while ((match = wordRegex.exec(trimmed)) !== null) {
    const word = match[1];
    const index = match.index;
    const before = trimmed.slice(0, index);
    const isSentenceStart = index === 0 || /(?:^|\n|[.!?]\s+)$/.test(before);
    if (
      !isSentenceStart &&
      !ALLOWED_CAPITALIZED_WORDS.has(word) &&
      !factWords.has(word.toLowerCase())
    ) {
      return {
        ok: false,
        error: "Briefing output contained an ungrounded proper name.",
      };
    }
  }

  return { ok: true, value: trimmed };
}
