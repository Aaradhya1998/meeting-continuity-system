import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@supabase/supabase-js";
import * as supabaseStore from "../lib/store-supabase";

vi.mock("@supabase/supabase-js", () => ({
  createClient: vi.fn(),
}));

const mockedCreateClient = vi.mocked(createClient);

describe("store-supabase", () => {
  const originalUrl = process.env.SUPABASE_URL;
  const originalKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const originalBackend = process.env.STORE_BACKEND;

  beforeEach(() => {
    mockedCreateClient.mockReset();
    delete process.env.SUPABASE_URL;
    delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    delete process.env.STORE_BACKEND;
  });

  afterEach(() => {
    if (originalUrl !== undefined) process.env.SUPABASE_URL = originalUrl;
    else delete process.env.SUPABASE_URL;

    if (originalKey !== undefined) {
      process.env.SUPABASE_SERVICE_ROLE_KEY = originalKey;
    } else {
      delete process.env.SUPABASE_SERVICE_ROLE_KEY;
    }

    if (originalBackend !== undefined) {
      process.env.STORE_BACKEND = originalBackend;
    } else {
      delete process.env.STORE_BACKEND;
    }

    vi.resetModules();
    vi.restoreAllMocks();
  });

  it("returns CONFIG_MISSING when SUPABASE_URL or SUPABASE_SERVICE_ROLE_KEY is missing", async () => {
    const res = await supabaseStore.listSeries();
    expect(res).toEqual({
      ok: false,
      error: {
        code: "CONFIG_MISSING",
        message: "Storage configuration is missing.",
      },
    });
    expect(mockedCreateClient).not.toHaveBeenCalled();

    process.env.SUPABASE_URL = "https://example.supabase.co";
    const resNoKey = await supabaseStore.getSeries("valid-id");
    expect(resNoKey.ok).toBe(false);
    if (!resNoKey.ok) {
      expect(resNoKey.error.code).toBe("CONFIG_MISSING");
    }
    expect(mockedCreateClient).not.toHaveBeenCalled();
  });

  it("rejects an invalid ID before creating any Supabase client", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";

    const getRes = await supabaseStore.getSeries("../etc");
    expect(getRes.ok).toBe(false);
    if (!getRes.ok) {
      expect(getRes.error.code).toBe("INVALID_ID");
    }

    const saveRes = await supabaseStore.saveSeries({
      id: "bad/id",
      name: "Bad",
      meetings: [],
    });
    expect(saveRes.ok).toBe(false);
    if (!saveRes.ok) {
      expect(saveRes.error.code).toBe("INVALID_ID");
    }

    expect(mockedCreateClient).not.toHaveBeenCalled();
  });

  it("dispatches to JSON store by default and Supabase store when STORE_BACKEND=supabase", async () => {
    vi.resetModules();

    const jsonGetSeries = vi.fn().mockResolvedValue({
      ok: true,
      value: { id: "s-1", name: "JSON", meetings: [] },
    });
    const supabaseGetSeries = vi.fn().mockResolvedValue({
      ok: true,
      value: { id: "s-1", name: "Supabase", meetings: [] },
    });

    vi.doMock("../lib/store-json", () => ({
      readStore: vi.fn(),
      writeStore: vi.fn(),
      getSeries: jsonGetSeries,
      saveSeries: vi.fn(),
      listSeries: vi.fn(),
      applyReconciliationToStore: vi.fn(),
    }));

    vi.doMock("../lib/store-supabase", () => ({
      readStore: vi.fn(),
      writeStore: vi.fn(),
      getSeries: supabaseGetSeries,
      saveSeries: vi.fn(),
      listSeries: vi.fn(),
      applyReconciliationToStore: vi.fn(),
    }));

    const store = await import("../lib/store");

    delete process.env.STORE_BACKEND;
    const defaultResult = await store.getSeries("s-1");
    expect(defaultResult.ok).toBe(true);
    expect(jsonGetSeries).toHaveBeenCalledWith("s-1", undefined);
    expect(supabaseGetSeries).not.toHaveBeenCalled();

    process.env.STORE_BACKEND = "supabase";
    const supaResult = await store.getSeries("s-1");
    expect(supaResult.ok).toBe(true);
    expect(supabaseGetSeries).toHaveBeenCalledWith("s-1", undefined);
  });

  it("assembles series, meetings, items, members, and teamLinks in getSeries", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";

    const tableData: Record<string, unknown> = {
      series: { id: "s-1", name: "Product Weekly" },
      meetings: [
        {
          id: "m-1",
          series_id: "s-1",
          title: "Kickoff",
          date: "2026-11-05",
          status: "extracted",
          transcript_lines: [{ line: 1, text: "Alice: Ship it." }],
        },
      ],
      items: [
        {
          id: "item-1",
          meeting_id: "m-1",
          type: "action",
          text: "Ship onboarding guide",
          owner: "Alice",
          due_date: null,
          source_lines: [1],
          link_status: "verified",
          flags: ["no_due_date"],
          status: "open",
          first_seen_meeting_id: "m-1",
          superseded_by: null,
          superseded_meeting_id: null,
          suggested_done_by: null,
        },
      ],
      series_members: [
        { series_id: "s-1", email: "alice@example.com", role: "organizer" },
      ],
      series_team_links: [
        { series_id: "s-1", team_id: "t-1", role: "member" },
      ],
    };

    const fromSpy = vi.fn((table: string) => {
      const result = { data: tableData[table] ?? [], error: null };
      const builder = {
        select: () => builder,
        eq: () => builder,
        in: () => builder,
        order: () => Promise.resolve(result),
        maybeSingle: () => Promise.resolve(result),
        then: (resolve: (val: typeof result) => unknown) =>
          Promise.resolve(result).then(resolve),
      };
      return builder;
    });
    mockedCreateClient.mockReturnValue(
      { from: fromSpy } as unknown as ReturnType<typeof createClient>
    );

    const res = await supabaseStore.getSeries("s-1");
    expect(res.ok).toBe(true);
    if (!res.ok) return;

    expect(fromSpy).toHaveBeenCalledTimes(5);

    expect(res.value.name).toBe("Product Weekly");
    expect(res.value.meetings).toHaveLength(1);
    expect(res.value.meetings[0].items[0].text).toBe("Ship onboarding guide");
    expect(res.value.members).toEqual([
      { email: "alice@example.com", role: "organizer" },
    ]);
    expect(res.value.teamLinks).toEqual([{ teamId: "t-1", role: "member" }]);
  });

  it("saveSeries skips unchanged rows, batches changed/new items, and deletes removed items", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";

    const upserts: Record<string, unknown[]> = {};
    const deletes: Record<string, unknown[]> = {};

    const existingRows: Record<string, unknown> = {
      series: { id: "s-1", name: "Product Weekly" },
      meetings: [
        {
          id: "m-1",
          series_id: "s-1",
          title: "Kickoff",
          date: "2026-11-05",
          status: "extracted",
          transcript_lines: [{ line: 1, text: "Alice: Ship it." }],
        },
      ],
      items: [
        {
          id: "item-unchanged",
          meeting_id: "m-1",
          type: "decision",
          text: "Ship on Monday",
          owner: null,
          due_date: null,
          source_lines: [1],
          link_status: "verified",
          flags: [],
          status: "open",
          first_seen_meeting_id: "m-1",
          superseded_by: null,
          superseded_meeting_id: null,
          suggested_done_by: null,
        },
        {
          id: "item-removed",
          meeting_id: "m-1",
          type: "action",
          text: "Old action",
          owner: null,
          due_date: null,
          source_lines: [1],
          link_status: "verified",
          flags: ["needs_owner", "no_due_date"],
          status: "open",
          first_seen_meeting_id: "m-1",
          superseded_by: null,
          superseded_meeting_id: null,
          suggested_done_by: null,
        },
      ],
      series_members: [
        { series_id: "s-1", email: "alice@example.com", role: "organizer" },
      ],
      series_team_links: [],
    };

    const fromSpy = vi.fn((table: string) => {
      const readResult = { data: existingRows[table] ?? [], error: null };
      const writeOk = Promise.resolve({ error: null });
      let pendingDelete = false;
      const builder = {
        select: () => builder,
        eq: () => builder,
        in: (_col: string, vals: unknown[]) => {
          if (pendingDelete) {
            deletes[table] = [...(deletes[table] ?? []), ...vals];
            return writeOk;
          }
          return builder;
        },
        order: () => Promise.resolve(readResult),
        maybeSingle: () => Promise.resolve(readResult),
        upsert: (rows: unknown) => {
          const list = Array.isArray(rows) ? rows : [rows];
          upserts[table] = [...(upserts[table] ?? []), ...list];
          return writeOk;
        },
        delete: () => {
          pendingDelete = true;
          return builder;
        },
        insert: (rows: unknown) => {
          const list = Array.isArray(rows) ? rows : [rows];
          upserts[table] = [...(upserts[table] ?? []), ...list];
          return writeOk;
        },
        then: (resolve: (val: typeof readResult) => unknown) =>
          Promise.resolve(readResult).then(resolve),
      };
      return builder;
    });
    mockedCreateClient.mockReturnValue(
      { from: fromSpy } as unknown as ReturnType<typeof createClient>
    );

    const saved = await supabaseStore.saveSeries({
      id: "s-1",
      name: "Product Weekly",
      members: [{ email: "alice@example.com", role: "organizer" }],
      meetings: [
        {
          id: "m-1",
          title: "Kickoff",
          date: "2026-11-05",
          status: "extracted",
          transcriptLines: [{ line: 1, text: "Alice: Ship it." }],
          items: [
            {
              id: "item-unchanged",
              type: "decision",
              text: "Ship on Monday",
              sourceLines: [1],
              linkStatus: "verified",
              flags: [],
              status: "open",
              firstSeenMeetingId: "m-1",
            },
            {
              id: "item-new",
              type: "action",
              text: "Publish notes",
              owner: "Bob",
              sourceLines: [1],
              linkStatus: "verified",
              flags: ["no_due_date"],
              status: "open",
              firstSeenMeetingId: "m-1",
            },
          ],
        },
      ],
    });

    expect(saved.ok).toBe(true);
    expect(upserts.series).toBeUndefined();
    expect(upserts.meetings).toBeUndefined();
    expect(upserts.series_members).toBeUndefined();
    expect(deletes.items).toEqual(["item-removed"]);
    expect(upserts.items).toHaveLength(1);
    expect((upserts.items[0] as { id: string }).id).toBe("item-new");
    // 5 reads in loadSeriesRows + 2 batched writes (items delete + items upsert).
    expect(fromSpy).toHaveBeenCalledTimes(7);
  });

  it("listSeries, listTeams, and getTeam batch queries without N+1 loops", async () => {
    process.env.SUPABASE_URL = "https://example.supabase.co";
    process.env.SUPABASE_SERVICE_ROLE_KEY = "test-service-role-key";

    const tableData: Record<string, unknown> = {
      series: [
        { id: "s-1", name: "Series 1" },
        { id: "s-2", name: "Series 2" },
      ],
      meetings: [
        {
          id: "m-1",
          series_id: "s-1",
          title: "M1",
          date: "2026-11-05",
          status: "extracted",
          transcript_lines: [],
        },
        {
          id: "m-2",
          series_id: "s-2",
          title: "M2",
          date: "2026-11-12",
          status: "not_extracted",
          transcript_lines: [],
        },
      ],
      items: [],
      series_members: [],
      series_team_links: [],
      teams: [{ id: "t-1", name: "Tech" }],
      team_members: [
        { team_id: "t-1", email: "alice@example.com", role: "organizer" },
      ],
    };

    const fromSpy = vi.fn((table: string) => {
      const result = {
        data:
          table === "teams" && isSingleTeam
            ? { id: "t-1", name: "Tech" }
            : (tableData[table] ?? []),
        error: null,
      };
      const builder = {
        select: () => builder,
        eq: () => builder,
        in: () => builder,
        order: () => Promise.resolve(result),
        maybeSingle: () => Promise.resolve(result),
        then: (resolve: (val: typeof result) => unknown) =>
          Promise.resolve(result).then(resolve),
      };
      return builder;
    });
    let isSingleTeam = false;

    mockedCreateClient.mockReturnValue(
      { from: fromSpy } as unknown as ReturnType<typeof createClient>
    );

    const seriesRes = await supabaseStore.listSeries();
    expect(seriesRes.ok).toBe(true);
    expect(fromSpy).toHaveBeenCalledTimes(5);

    fromSpy.mockClear();
    const teamsRes = await supabaseStore.listTeams();
    expect(teamsRes.ok).toBe(true);
    expect(fromSpy).toHaveBeenCalledTimes(2);

    fromSpy.mockClear();
    isSingleTeam = true;
    const teamRes = await supabaseStore.getTeam("t-1");
    expect(teamRes.ok).toBe(true);
    expect(fromSpy).toHaveBeenCalledTimes(2);
  });
});
