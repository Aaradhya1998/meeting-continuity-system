import { promises as fs } from "node:fs";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import type { Series, Store } from "../lib/schema";
import { getSeries, listSeries, readStore, saveSeries, writeStore } from "../lib/store";

describe("store", () => {
  let tempDir: string;

  beforeEach(async () => {
    tempDir = await fs.mkdtemp(path.join(os.tmpdir(), "mce-store-test-"));
  });

  afterEach(async () => {
    await fs.rm(tempDir, { recursive: true, force: true });
  });

  it("returns an empty store when store.json does not exist", async () => {
    const result = await readStore(tempDir);
    expect(result).toEqual({
      ok: true,
      value: { schemaVersion: 1, series: [] },
    });
  });

  it("round-trips writeStore and readStore in a temporary directory", async () => {
    const sampleStore: Store = {
      schemaVersion: 1,
      series: [
        {
          id: "product-weekly",
          name: "Product Weekly",
          meetings: [
            {
              id: "m-1",
              date: "2026-12-06",
              title: "Kickoff",
              transcriptLines: [{ line: 1, text: "Alice: Let's ship Part 1." }],
              items: [
                {
                  id: "item-1",
                  type: "action",
                  text: "Ship Part 1",
                  owner: "Alice",
                  sourceLines: [1],
                  linkStatus: "verified",
                  flags: ["no_due_date"],
                  status: "open",
                  firstSeenMeetingId: "m-1",
                },
              ],
              status: "extracted",
            },
          ],
        },
      ],
    };

    const writeResult = await writeStore(sampleStore, tempDir);
    expect(writeResult.ok).toBe(true);

    const readResult = await readStore(tempDir);
    expect(readResult).toEqual({ ok: true, value: sampleStore });
  });

  it("saves and retrieves a series by ID", async () => {
    const series: Series = {
      id: "ops-sync",
      name: "Ops Sync",
      meetings: [],
    };

    const saveResult = await saveSeries(series, tempDir);
    expect(saveResult).toEqual({ ok: true, value: series });

    const getResult = await getSeries("ops-sync", tempDir);
    expect(getResult).toEqual({ ok: true, value: series });

    const listResult = await listSeries(tempDir);
    expect(listResult).toEqual({ ok: true, value: [series] });
  });

  it("rejects an invalid ID before touching any file", async () => {
    const nonExistentDir = path.join(tempDir, "never-created");

    const getResult = await getSeries("../etc", nonExistentDir);
    expect(getResult.ok).toBe(false);
    if (!getResult.ok) {
      expect(getResult.error.code).toBe("INVALID_ID");
    }

    const saveResult = await saveSeries(
      { id: "bad/id", name: "Bad", meetings: [] },
      nonExistentDir
    );
    expect(saveResult.ok).toBe(false);
    if (!saveResult.ok) {
      expect(saveResult.error.code).toBe("INVALID_ID");
    }

    await expect(fs.access(nonExistentDir)).rejects.toThrow();
  });
});
