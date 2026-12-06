import { describe, expect, it } from "vitest";
import { isValidId } from "../lib/ids";
import {
  addMeeting,
  attachTranscript,
  createSeries,
  MAX_MEETING_TITLE_LENGTH,
  MAX_SERIES_NAME_LENGTH,
} from "../lib/ingest";
import type { Series } from "../lib/schema";

describe("createSeries", () => {
  it("creates a series with a trimmed name and valid UUID", () => {
    const result = createSeries("  Product Weekly  ");
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.name).toBe("Product Weekly");
    expect(isValidId(result.value.id)).toBe(true);
    expect(result.value.meetings).toEqual([]);
  });

  it("rejects empty, whitespace-only, and overlong names", () => {
    const empty = createSeries("");
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error.code).toBe("INVALID_NAME");

    const spaces = createSeries("   ");
    expect(spaces.ok).toBe(false);

    const tooLong = createSeries("a".repeat(MAX_SERIES_NAME_LENGTH + 1));
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.error.code).toBe("INVALID_NAME");
  });
});

describe("addMeeting", () => {
  it("appends a meeting with status not_extracted", () => {
    const created = createSeries("Ops Sync");
    expect(created.ok).toBe(true);
    if (!created.ok) return;

    const added = addMeeting(created.value, {
      title: "  Weekly Review  ",
      date: "2026-12-06",
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;

    expect(added.value.meeting.title).toBe("Weekly Review");
    expect(added.value.meeting.date).toBe("2026-12-06");
    expect(added.value.meeting.status).toBe("not_extracted");
    expect(added.value.meeting.transcriptLines).toEqual([]);
    expect(added.value.series.meetings).toHaveLength(1);
  });

  it("rejects bad date formats and invalid titles", () => {
    const created = createSeries("Ops Sync");
    if (!created.ok) throw new Error("setup failed");

    const badDate = addMeeting(created.value, {
      title: "Sync",
      date: "12/06/2026",
    });
    expect(badDate.ok).toBe(false);
    if (!badDate.ok) expect(badDate.error.code).toBe("INVALID_DATE");

    const invalidCalendarDate = addMeeting(created.value, {
      title: "Sync",
      date: "2026-02-30",
    });
    expect(invalidCalendarDate.ok).toBe(false);
    if (!invalidCalendarDate.ok) {
      expect(invalidCalendarDate.error.code).toBe("INVALID_DATE");
    }

    const emptyTitle = addMeeting(created.value, {
      title: "   ",
      date: "2026-12-06",
    });
    expect(emptyTitle.ok).toBe(false);
    if (!emptyTitle.ok) expect(emptyTitle.error.code).toBe("INVALID_TITLE");

    const longTitle = addMeeting(created.value, {
      title: "t".repeat(MAX_MEETING_TITLE_LENGTH + 1),
      date: "2026-12-06",
    });
    expect(longTitle.ok).toBe(false);
    if (!longTitle.ok) expect(longTitle.error.code).toBe("INVALID_TITLE");
  });
});

describe("attachTranscript", () => {
  it("numbers lines from 1, stores them on the right meeting, and resets extraction state", () => {
    const series: Series = {
      id: "series-1",
      name: "Product Weekly",
      meetings: [
        {
          id: "m-1",
          title: "Meeting 1",
          date: "2026-12-01",
          transcriptLines: [],
          items: [],
          status: "not_extracted",
        },
        {
          id: "m-2",
          title: "Meeting 2",
          date: "2026-12-06",
          transcriptLines: [{ line: 1, text: "Old line" }],
          items: [
            {
              id: "item-1",
              type: "decision",
              text: "Old decision",
              sourceLines: [1],
              linkStatus: "verified",
              flags: [],
              status: "open",
              firstSeenMeetingId: "m-2",
            },
          ],
          status: "extracted",
        },
      ],
    };

    const attached = attachTranscript(series, "m-2", "Alice: First\nBob: Second");
    expect(attached.ok).toBe(true);
    if (!attached.ok) return;

    expect(attached.value.meeting.id).toBe("m-2");
    expect(attached.value.meeting.status).toBe("not_extracted");
    expect(attached.value.meeting.items).toEqual([]);
    expect(attached.value.meeting.transcriptLines).toEqual([
      { line: 1, text: "Alice: First" },
      { line: 2, text: "Bob: Second" },
    ]);
    expect(attached.value.series.meetings[0].transcriptLines).toEqual([]);
  });

  it("rejects an unknown meeting ID", () => {
    const created = createSeries("Product Weekly");
    if (!created.ok) throw new Error("setup failed");

    const attached = attachTranscript(created.value, "missing-id", "Hello");
    expect(attached.ok).toBe(false);
    if (!attached.ok) {
      expect(attached.error.code).toBe("MEETING_NOT_FOUND");
    }
  });
});
