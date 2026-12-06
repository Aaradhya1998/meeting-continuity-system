import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { extractMeeting } from "../lib/extract-service";
import { extractJson } from "../lib/llm";
import type { Series } from "../lib/schema";
import { getSeries, saveSeries } from "../lib/store";

vi.mock("../lib/llm", () => ({
  extractJson: vi.fn(),
}));

const mockedExtractJson = vi.mocked(extractJson);

describe("extractMeeting", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "mce-extract-test-"));
    mockedExtractJson.mockReset();
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  async function seedSeries(withTranscript: boolean): Promise<Series> {
    const series: Series = {
      id: "series-1",
      name: "Product Weekly",
      meetings: [
        {
          id: "meeting-1",
          title: "Sprint Review",
          date: "2026-12-06",
          transcriptLines: withTranscript
            ? [
                {
                  line: 1,
                  text: "Alice: We agreed to ship the new onboarding checklist on Monday.",
                },
                {
                  line: 2,
                  text: "Bob: I will publish the release notes by December 10.",
                },
              ]
            : [],
          items: [],
          status: "not_extracted",
        },
      ],
    };
    const saved = await saveSeries(series, tempDir);
    if (!saved.ok) throw new Error("Failed to seed test store");
    return saved.value;
  }

  it("stores verified and flagged items on success", async () => {
    await seedSeries(true);

    mockedExtractJson.mockResolvedValueOnce({
      ok: true,
      value: JSON.stringify({
        items: [
          {
            type: "decision",
            text: "Ship the new onboarding checklist on Monday",
            owner: null,
            dueDate: null,
            sourceLines: [1],
          },
          {
            type: "action",
            text: "Publish the release notes by December 10",
            owner: "Bob",
            dueDate: "2026-12-10",
            sourceLines: [2],
          },
        ],
      }),
    });

    const result = await extractMeeting("series-1", "meeting-1", {
      baseDir: tempDir,
    });
    expect(result.ok).toBe(true);
    if (!result.ok) return;

    expect(result.value.status).toBe("extracted");
    expect(result.value.items).toHaveLength(2);
    expect(result.value.items[0].linkStatus).toBe("verified");
    expect(result.value.items[0].flags).not.toContain("needs_owner");
    expect(result.value.items[1].owner).toBe("Bob");

    const persisted = await getSeries("series-1", tempDir);
    expect(persisted.ok).toBe(true);
    if (persisted.ok) {
      expect(persisted.value.meetings[0].status).toBe("extracted");
      expect(persisted.value.meetings[0].items).toHaveLength(2);
    }
  });

  it("retries once when the first response is invalid JSON and succeeds on retry", async () => {
    await seedSeries(true);

    mockedExtractJson
      .mockResolvedValueOnce({ ok: true, value: "not valid json" })
      .mockResolvedValueOnce({
        ok: true,
        value: JSON.stringify({
          items: [
            {
              type: "decision",
              text: "Ship the new onboarding checklist on Monday",
              owner: null,
              dueDate: null,
              sourceLines: [1],
            },
          ],
        }),
      });

    const result = await extractMeeting("series-1", "meeting-1", {
      baseDir: tempDir,
    });
    expect(result.ok).toBe(true);
    expect(mockedExtractJson).toHaveBeenCalledTimes(2);
  });

  it("sets extraction_failed and keeps transcript after two invalid responses", async () => {
    await seedSeries(true);

    mockedExtractJson
      .mockResolvedValueOnce({ ok: true, value: "bad output 1" })
      .mockResolvedValueOnce({ ok: true, value: "bad output 2" });

    const result = await extractMeeting("series-1", "meeting-1", {
      baseDir: tempDir,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("EXTRACTION_FAILED");
    }

    const persisted = await getSeries("series-1", tempDir);
    expect(persisted.ok).toBe(true);
    if (persisted.ok) {
      const meeting = persisted.value.meetings[0];
      expect(meeting.status).toBe("extraction_failed");
      expect(meeting.transcriptLines).toHaveLength(2);
    }
  });

  it("returns a clear error without calling the LLM when there is no transcript", async () => {
    await seedSeries(false);

    const result = await extractMeeting("series-1", "meeting-1", {
      baseDir: tempDir,
    });
    expect(result.ok).toBe(false);
    if (!result.ok) {
      expect(result.error.code).toBe("NO_TRANSCRIPT");
    }
    expect(mockedExtractJson).not.toHaveBeenCalled();
  });
});
