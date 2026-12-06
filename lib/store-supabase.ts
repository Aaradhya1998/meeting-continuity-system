import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import { isValidId } from "./ids";
import {
  applyReconciliation,
  type ConfirmReconcileInput,
} from "./reconcile";
import {
  SeriesSchema,
  StoreSchema,
  TeamSchema,
  type Item,
  type Meeting,
  type Series,
  type Store,
  type Team,
} from "./schema";
import {
  CONFLICT_ERROR_MESSAGE,
  timestampsDiffer,
  type StoreResult,
} from "./store-json";

interface SeriesRow {
  id: string;
  name: string;
  updated_at?: string | null;
}

interface MeetingRow {
  id: string;
  series_id: string;
  title: string;
  date: string;
  status: string;
  transcript_lines: unknown;
  updated_at?: string | null;
}

interface ItemRow {
  id: string;
  meeting_id: string;
  type: string;
  text: string;
  owner: string | null;
  due_date: string | null;
  source_lines: unknown;
  link_status: string;
  flags: unknown;
  status: string;
  first_seen_meeting_id: string;
  superseded_by: string | null;
  superseded_meeting_id: string | null;
  suggested_done_by: unknown;
}

interface MemberRow {
  series_id: string;
  email: string;
  role: string;
}

interface TeamLinkRow {
  series_id: string;
  team_id: string;
  role: string;
}

interface TeamRow {
  id: string;
  name: string;
}

interface TeamMemberRow {
  team_id: string;
  email: string;
  role: string;
}

function createSupabaseClient():
  | { ok: true; client: SupabaseClient }
  | { ok: false; result: StoreResult<never> } {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();

  if (!url || !serviceRoleKey) {
    return {
      ok: false,
      result: {
        ok: false,
        error: {
          code: "CONFIG_MISSING",
          message: "Storage configuration is missing.",
        },
      },
    };
  }

  return {
    ok: true,
    client: createClient(url, serviceRoleKey, {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }),
  };
}

function assembleSeries(
  seriesRow: SeriesRow,
  meetingRows: MeetingRow[],
  itemsByMeeting: Map<string, unknown[]>,
  memberRows: MemberRow[],
  teamLinkRows: TeamLinkRow[]
): unknown {
  const meetings = meetingRows.map((m) => ({
    id: m.id,
    date: m.date,
    title: m.title,
    transcriptLines: m.transcript_lines,
    items: itemsByMeeting.get(m.id) ?? [],
    status: m.status,
    ...(m.updated_at ? { updatedAt: m.updated_at } : {}),
  }));

  const members = memberRows.map((m) => ({
    email: m.email,
    role: m.role,
  }));

  const teamLinks = teamLinkRows.map((l) => ({
    teamId: l.team_id,
    role: l.role,
  }));

  return {
    id: seriesRow.id,
    name: seriesRow.name,
    meetings,
    ...(members.length > 0 ? { members } : {}),
    ...(teamLinks.length > 0 ? { teamLinks } : {}),
    ...(seriesRow.updated_at ? { updatedAt: seriesRow.updated_at } : {}),
  };
}

function groupItemsByMeeting(itemRows: ItemRow[]): Map<string, unknown[]> {
  const itemsByMeeting = new Map<string, unknown[]>();
  for (const row of itemRows) {
    const list = itemsByMeeting.get(row.meeting_id) ?? [];
    list.push({
      id: row.id,
      type: row.type,
      text: row.text,
      ...(row.owner !== null ? { owner: row.owner } : {}),
      ...(row.due_date !== null ? { dueDate: row.due_date } : {}),
      sourceLines: row.source_lines,
      linkStatus: row.link_status,
      flags: row.flags,
      status: row.status,
      firstSeenMeetingId: row.first_seen_meeting_id,
      ...(row.superseded_by !== null
        ? { supersededBy: row.superseded_by }
        : {}),
      ...(row.superseded_meeting_id !== null
        ? { supersededMeetingId: row.superseded_meeting_id }
        : {}),
      ...(row.suggested_done_by !== null
        ? { suggestedDoneBy: row.suggested_done_by }
        : {}),
    });
    itemsByMeeting.set(row.meeting_id, list);
  }
  return itemsByMeeting;
}

const ITEM_SELECT_COLUMNS =
  "id, meeting_id, type, text, owner, due_date, source_lines, link_status, flags, status, first_seen_meeting_id, superseded_by, superseded_meeting_id, suggested_done_by";

interface LoadedSeriesRows {
  seriesRow: SeriesRow | null;
  meetingRows: MeetingRow[];
  itemRows: ItemRow[];
  memberRows: MemberRow[];
  teamLinkRows: TeamLinkRow[];
}

async function loadSeriesRows(
  client: SupabaseClient,
  id: string
): Promise<StoreResult<LoadedSeriesRows>> {
  const [seriesRes, meetingsRes, membersRes, linksRes] = await Promise.all([
    client
      .from("series")
      .select("id, name, updated_at")
      .eq("id", id)
      .maybeSingle(),
    client
      .from("meetings")
      .select(
        "id, series_id, title, date, status, transcript_lines, updated_at"
      )
      .eq("series_id", id)
      .order("date", { ascending: true }),
    client
      .from("series_members")
      .select("series_id, email, role")
      .eq("series_id", id),
    client
      .from("series_team_links")
      .select("series_id, team_id, role")
      .eq("series_id", id),
  ]);

  if (seriesRes.error) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load series." },
    };
  }
  if (meetingsRes.error) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load meetings." },
    };
  }
  if (membersRes.error) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load members." },
    };
  }
  if (linksRes.error) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load team links." },
    };
  }

  const meetingRows = (meetingsRes.data ?? []) as MeetingRow[];
  let itemRows: ItemRow[] = [];

  if (seriesRes.data && meetingRows.length > 0) {
    const meetingIds = meetingRows.map((m) => String(m.id));
    const itemsRes = await client
      .from("items")
      .select(ITEM_SELECT_COLUMNS)
      .in("meeting_id", meetingIds);

    if (itemsRes.error) {
      return {
        ok: false,
        error: { code: "READ_ERROR", message: "Failed to load items." },
      };
    }
    itemRows = (itemsRes.data ?? []) as ItemRow[];
  }

  return {
    ok: true,
    value: {
      seriesRow: (seriesRes.data as SeriesRow | null) ?? null,
      meetingRows,
      itemRows,
      memberRows: (membersRes.data ?? []) as MemberRow[],
      teamLinkRows: (linksRes.data ?? []) as TeamLinkRow[],
    },
  };
}

export async function readStore(
  _baseDir?: string
): Promise<StoreResult<Store>> {
  void _baseDir;
  const [seriesResult, teamsResult] = await Promise.all([
    listSeries(),
    listTeams(),
  ]);
  if (!seriesResult.ok) {
    return seriesResult;
  }
  if (!teamsResult.ok) {
    return teamsResult;
  }

  const parsed = StoreSchema.safeParse({
    schemaVersion: 1,
    series: seriesResult.value,
    ...(teamsResult.value.length > 0 ? { teams: teamsResult.value } : {}),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Store data failed schema validation.",
      },
    };
  }

  return { ok: true, value: parsed.data };
}

export async function writeStore(
  store: Store,
  _baseDir?: string
): Promise<StoreResult<Store>> {
  void _baseDir;
  const parsed = StoreSchema.safeParse(store);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Store data failed schema validation.",
      },
    };
  }

  const clientResult = createSupabaseClient();
  if (!clientResult.ok) {
    return clientResult.result;
  }
  const client = clientResult.client;

  const keepSeriesIds = parsed.data.series.map((s) => s.id);
  const { data: existingSeries, error: listError } = await client
    .from("series")
    .select("id");
  if (listError) {
    return {
      ok: false,
      error: { code: "WRITE_ERROR", message: "Failed to update store." },
    };
  }

  const deleteIds = (existingSeries ?? [])
    .map((row) => String(row.id))
    .filter((id) => !keepSeriesIds.includes(id));

  if (deleteIds.length > 0) {
    const { error: delError } = await client
      .from("series")
      .delete()
      .in("id", deleteIds);
    if (delError) {
      return {
        ok: false,
        error: { code: "WRITE_ERROR", message: "Failed to update store." },
      };
    }
  }

  for (const series of parsed.data.series) {
    const saved = await saveSeries(series);
    if (!saved.ok) {
      return saved;
    }
  }

  return { ok: true, value: parsed.data };
}

export async function getSeries(
  id: string,
  _baseDir?: string
): Promise<StoreResult<Series>> {
  void _baseDir;
  if (!isValidId(id)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: `Invalid series ID "${id}".`,
      },
    };
  }

  const clientResult = createSupabaseClient();
  if (!clientResult.ok) {
    return clientResult.result;
  }

  const loaded = await loadSeriesRows(clientResult.client, id);
  if (!loaded.ok) {
    return loaded;
  }

  const { seriesRow, meetingRows, itemRows, memberRows, teamLinkRows } =
    loaded.value;
  if (!seriesRow) {
    return {
      ok: false,
      error: { code: "NOT_FOUND", message: `Series "${id}" was not found.` },
    };
  }

  const assembled = assembleSeries(
    seriesRow,
    meetingRows,
    groupItemsByMeeting(itemRows),
    memberRows,
    teamLinkRows
  );
  const parsed = SeriesSchema.safeParse(assembled);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Series data failed schema validation.",
      },
    };
  }

  return { ok: true, value: parsed.data };
}

function meetingRowChanged(existing: MeetingRow, next: Meeting): boolean {
  return (
    existing.title !== next.title ||
    existing.date !== next.date ||
    existing.status !== next.status ||
    JSON.stringify(existing.transcript_lines) !==
      JSON.stringify(next.transcriptLines)
  );
}

async function syncMeetings(
  client: SupabaseClient,
  seriesId: string,
  meetings: Meeting[],
  existingMeetings: MeetingRow[],
  now: string
): Promise<StoreResult<true>> {
  const keepIds = new Set(meetings.map((m) => m.id));
  const deleteIds = existingMeetings
    .map((row) => String(row.id))
    .filter((id) => !keepIds.has(id));

  if (deleteIds.length > 0) {
    const { error: delError } = await client
      .from("meetings")
      .delete()
      .in("id", deleteIds);
    if (delError) {
      return {
        ok: false,
        error: { code: "WRITE_ERROR", message: "Failed to delete meetings." },
      };
    }
  }

  const existingById = new Map(existingMeetings.map((row) => [row.id, row]));
  const changedRows = meetings
    .filter((m) => {
      const prev = existingById.get(m.id);
      return !prev || meetingRowChanged(prev, m);
    })
    .map((m) => ({
      id: m.id,
      series_id: seriesId,
      title: m.title,
      date: m.date,
      status: m.status,
      transcript_lines: m.transcriptLines,
      updated_at: now,
    }));

  if (changedRows.length > 0) {
    const { error: upsertError } = await client
      .from("meetings")
      .upsert(changedRows, { onConflict: "id" });

    if (upsertError) {
      return {
        ok: false,
        error: { code: "WRITE_ERROR", message: "Failed to save meetings." },
      };
    }
  }

  return { ok: true, value: true };
}

function itemRowChanged(
  existing: ItemRow,
  meetingId: string,
  next: Item
): boolean {
  return (
    existing.meeting_id !== meetingId ||
    existing.type !== next.type ||
    existing.text !== next.text ||
    existing.owner !== (next.owner ?? null) ||
    existing.due_date !== (next.dueDate ?? null) ||
    existing.link_status !== next.linkStatus ||
    existing.status !== next.status ||
    existing.first_seen_meeting_id !== next.firstSeenMeetingId ||
    existing.superseded_by !== (next.supersededBy ?? null) ||
    existing.superseded_meeting_id !== (next.supersededMeetingId ?? null) ||
    JSON.stringify(existing.source_lines) !==
      JSON.stringify(next.sourceLines) ||
    JSON.stringify(existing.flags) !== JSON.stringify(next.flags) ||
    JSON.stringify(existing.suggested_done_by ?? null) !==
      JSON.stringify(next.suggestedDoneBy ?? null)
  );
}

async function syncItems(
  client: SupabaseClient,
  meetings: Meeting[],
  existingItems: ItemRow[],
  now: string
): Promise<StoreResult<true>> {
  const desired = meetings.flatMap((meeting) =>
    meeting.items.map((item) => ({ meetingId: meeting.id, item }))
  );
  const keepIds = new Set(desired.map((entry) => entry.item.id));
  const deleteIds = existingItems
    .map((row) => String(row.id))
    .filter((id) => !keepIds.has(id));

  if (deleteIds.length > 0) {
    const { error: delError } = await client
      .from("items")
      .delete()
      .in("id", deleteIds);
    if (delError) {
      return {
        ok: false,
        error: { code: "WRITE_ERROR", message: "Failed to delete items." },
      };
    }
  }

  const existingById = new Map(existingItems.map((row) => [row.id, row]));
  const changedRows = desired
    .filter(({ meetingId, item }) => {
      const prev = existingById.get(item.id);
      return !prev || itemRowChanged(prev, meetingId, item);
    })
    .map(({ meetingId, item }) => ({
      id: item.id,
      meeting_id: meetingId,
      type: item.type,
      text: item.text,
      owner: item.owner ?? null,
      due_date: item.dueDate ?? null,
      source_lines: item.sourceLines,
      link_status: item.linkStatus,
      flags: item.flags,
      status: item.status,
      first_seen_meeting_id: item.firstSeenMeetingId,
      superseded_by: item.supersededBy ?? null,
      superseded_meeting_id: item.supersededMeetingId ?? null,
      suggested_done_by: item.suggestedDoneBy ?? null,
      updated_at: now,
    }));

  if (changedRows.length > 0) {
    const { error: upsertError } = await client
      .from("items")
      .upsert(changedRows, { onConflict: "id" });

    if (upsertError) {
      return {
        ok: false,
        error: { code: "WRITE_ERROR", message: "Failed to save items." },
      };
    }
  }

  return { ok: true, value: true };
}

function samePairSet(
  a: Array<[string, string]>,
  b: Array<[string, string]>
): boolean {
  if (a.length !== b.length) return false;
  const sortKey = (pair: [string, string]) => `${pair[0]}:${pair[1]}`;
  const sortedA = a.map(sortKey).sort();
  const sortedB = b.map(sortKey).sort();
  return sortedA.every((val, idx) => val === sortedB[idx]);
}

async function syncMembers(
  client: SupabaseClient,
  seriesId: string,
  members: Series["members"],
  existingMembers: MemberRow[]
): Promise<StoreResult<true>> {
  const nextPairs: Array<[string, string]> = (members ?? []).map((m) => [
    m.email.toLowerCase(),
    m.role,
  ]);
  const prevPairs: Array<[string, string]> = existingMembers.map((m) => [
    m.email.toLowerCase(),
    m.role,
  ]);
  if (samePairSet(prevPairs, nextPairs)) {
    return { ok: true, value: true };
  }

  const { error: delError } = await client
    .from("series_members")
    .delete()
    .eq("series_id", seriesId);

  if (delError) {
    return {
      ok: false,
      error: { code: "WRITE_ERROR", message: "Failed to update members." },
    };
  }

  if (members && members.length > 0) {
    const memberRows = members.map((m) => ({
      series_id: seriesId,
      email: m.email.toLowerCase(),
      role: m.role,
    }));

    const { error: insertError } = await client
      .from("series_members")
      .insert(memberRows);

    if (insertError) {
      return {
        ok: false,
        error: { code: "WRITE_ERROR", message: "Failed to save members." },
      };
    }
  }

  return { ok: true, value: true };
}

async function syncTeamLinks(
  client: SupabaseClient,
  seriesId: string,
  teamLinks: Series["teamLinks"],
  existingLinks: TeamLinkRow[]
): Promise<StoreResult<true>> {
  const nextPairs: Array<[string, string]> = (teamLinks ?? []).map((l) => [
    l.teamId,
    l.role,
  ]);
  const prevPairs: Array<[string, string]> = existingLinks.map((l) => [
    l.team_id,
    l.role,
  ]);
  if (samePairSet(prevPairs, nextPairs)) {
    return { ok: true, value: true };
  }

  const { error: delError } = await client
    .from("series_team_links")
    .delete()
    .eq("series_id", seriesId);

  if (delError) {
    return {
      ok: false,
      error: { code: "WRITE_ERROR", message: "Failed to update team links." },
    };
  }

  if (teamLinks && teamLinks.length > 0) {
    const rows = teamLinks.map((l) => ({
      series_id: seriesId,
      team_id: l.teamId,
      role: l.role,
    }));

    const { error: insertError } = await client
      .from("series_team_links")
      .insert(rows);

    if (insertError) {
      return {
        ok: false,
        error: { code: "WRITE_ERROR", message: "Failed to save team links." },
      };
    }
  }

  return { ok: true, value: true };
}

export async function saveSeries(
  series: Series,
  _baseDir?: string,
  expectedUpdatedAt?: string
): Promise<StoreResult<Series>> {
  void _baseDir;
  if (!isValidId(series.id)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: `Invalid series ID "${series.id}".`,
      },
    };
  }

  const parsedSeries = SeriesSchema.safeParse(series);
  if (!parsedSeries.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Series data failed schema validation.",
      },
    };
  }

  const clientResult = createSupabaseClient();
  if (!clientResult.ok) {
    return clientResult.result;
  }
  const client = clientResult.client;

  const existingResult = await loadSeriesRows(client, parsedSeries.data.id);
  if (!existingResult.ok) {
    return existingResult;
  }
  const existing = existingResult.value;
  if (
    expectedUpdatedAt !== undefined &&
    existing.seriesRow &&
    timestampsDiffer(existing.seriesRow.updated_at ?? undefined, expectedUpdatedAt)
  ) {
    return {
      ok: false,
      error: {
        code: "CONFLICT",
        message: CONFLICT_ERROR_MESSAGE,
      },
    };
  }

  const now = new Date().toISOString();

  // Order: series -> meetings -> items
  if (
    !existing.seriesRow ||
    existing.seriesRow.name !== parsedSeries.data.name ||
    expectedUpdatedAt !== undefined
  ) {
    const { error: seriesError } = await client.from("series").upsert(
      {
        id: parsedSeries.data.id,
        name: parsedSeries.data.name,
        updated_at: now,
      },
      { onConflict: "id" }
    );
    if (seriesError) {
      return {
        ok: false,
        error: { code: "WRITE_ERROR", message: "Failed to save series." },
      };
    }
  }

  const meetingsResult = await syncMeetings(
    client,
    parsedSeries.data.id,
    parsedSeries.data.meetings,
    existing.meetingRows,
    now
  );
  if (!meetingsResult.ok) {
    return meetingsResult;
  }

  const itemsResult = await syncItems(
    client,
    parsedSeries.data.meetings,
    existing.itemRows,
    now
  );
  if (!itemsResult.ok) {
    return itemsResult;
  }

  const membersResult = await syncMembers(
    client,
    parsedSeries.data.id,
    parsedSeries.data.members,
    existing.memberRows
  );
  if (!membersResult.ok) {
    return membersResult;
  }

  const linksResult = await syncTeamLinks(
    client,
    parsedSeries.data.id,
    parsedSeries.data.teamLinks,
    existing.teamLinkRows
  );
  if (!linksResult.ok) {
    return linksResult;
  }

  return {
    ok: true,
    value: {
      ...parsedSeries.data,
      updatedAt: now,
    },
  };
}

export async function listSeries(
  _baseDir?: string
): Promise<StoreResult<Series[]>> {
  void _baseDir;
  const clientResult = createSupabaseClient();
  if (!clientResult.ok) {
    return clientResult.result;
  }
  const client = clientResult.client;

  const { data: seriesRows, error: seriesError } = await client
    .from("series")
    .select("id, name")
    .order("created_at", { ascending: true });

  if (seriesError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to list series." },
    };
  }

  if (!seriesRows || seriesRows.length === 0) {
    return { ok: true, value: [] };
  }

  const seriesIds = seriesRows.map((s) => String(s.id));
  const [meetingsRes, membersRes, linksRes] = await Promise.all([
    client
      .from("meetings")
      .select("id, series_id, title, date, status, transcript_lines")
      .in("series_id", seriesIds)
      .order("date", { ascending: true }),
    client
      .from("series_members")
      .select("series_id, email, role")
      .in("series_id", seriesIds),
    client
      .from("series_team_links")
      .select("series_id, team_id, role")
      .in("series_id", seriesIds),
  ]);

  if (meetingsRes.error) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load meetings." },
    };
  }
  if (membersRes.error) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load members." },
    };
  }
  if (linksRes.error) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load team links." },
    };
  }

  const meetingRows = (meetingsRes.data ?? []) as MeetingRow[];
  const meetingIds = meetingRows.map((m) => String(m.id));
  let itemRows: ItemRow[] = [];

  if (meetingIds.length > 0) {
    const { data: fetchedItems, error: itemsError } = await client
      .from("items")
      .select(ITEM_SELECT_COLUMNS)
      .in("meeting_id", meetingIds);

    if (itemsError) {
      return {
        ok: false,
        error: { code: "READ_ERROR", message: "Failed to load items." },
      };
    }
    itemRows = (fetchedItems ?? []) as ItemRow[];
  }

  const itemsByMeeting = groupItemsByMeeting(itemRows);
  const meetingsBySeries = new Map<string, MeetingRow[]>();
  for (const m of meetingRows) {
    const list = meetingsBySeries.get(m.series_id) ?? [];
    list.push(m);
    meetingsBySeries.set(m.series_id, list);
  }

  const membersBySeries = new Map<string, MemberRow[]>();
  for (const mem of (membersRes.data ?? []) as MemberRow[]) {
    const list = membersBySeries.get(mem.series_id) ?? [];
    list.push(mem);
    membersBySeries.set(mem.series_id, list);
  }

  const linksBySeries = new Map<string, TeamLinkRow[]>();
  for (const link of (linksRes.data ?? []) as TeamLinkRow[]) {
    const list = linksBySeries.get(link.series_id) ?? [];
    list.push(link);
    linksBySeries.set(link.series_id, list);
  }

  const assembledList: Series[] = [];
  for (const s of seriesRows as SeriesRow[]) {
    const assembled = assembleSeries(
      s,
      meetingsBySeries.get(s.id) ?? [],
      itemsByMeeting,
      membersBySeries.get(s.id) ?? [],
      linksBySeries.get(s.id) ?? []
    );
    const parsed = SeriesSchema.safeParse(assembled);
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Series data failed schema validation.",
        },
      };
    }
    assembledList.push(parsed.data);
  }

  return { ok: true, value: assembledList };
}

export async function applyReconciliationToStore(
  seriesId: string,
  input: ConfirmReconcileInput,
  _baseDir?: string
): Promise<StoreResult<Series>> {
  void _baseDir;
  if (!isValidId(seriesId) || !isValidId(input.itemId)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: "Invalid series or item ID.",
      },
    };
  }
  if (input.byItemId !== undefined && !isValidId(input.byItemId)) {
    return {
      ok: false,
      error: {
        code: "INVALID_ID",
        message: "Invalid source item ID.",
      },
    };
  }

  const seriesResult = await getSeries(seriesId);
  if (!seriesResult.ok) {
    return seriesResult;
  }

  const applied = applyReconciliation(seriesResult.value, input);
  if (!applied.ok) {
    return {
      ok: false,
      error: {
        code:
          applied.error.code === "ITEM_NOT_FOUND"
            ? "NOT_FOUND"
            : "VALIDATION_ERROR",
        message: applied.error.message,
      },
    };
  }

  return saveSeries(applied.value);
}

export async function listTeams(
  _baseDir?: string
): Promise<StoreResult<Team[]>> {
  void _baseDir;
  const clientResult = createSupabaseClient();
  if (!clientResult.ok) {
    return clientResult.result;
  }
  const client = clientResult.client;

  const { data: teamRows, error: teamsError } = await client
    .from("teams")
    .select("id, name")
    .order("created_at", { ascending: true });

  if (teamsError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to list teams." },
    };
  }

  if (!teamRows || teamRows.length === 0) {
    return { ok: true, value: [] };
  }

  const teamIds = teamRows.map((t) => String(t.id));
  const { data: memberRows, error: membersError } = await client
    .from("team_members")
    .select("team_id, email, role")
    .in("team_id", teamIds);

  if (membersError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load team members." },
    };
  }

  const membersByTeam = new Map<string, TeamMemberRow[]>();
  for (const m of (memberRows ?? []) as TeamMemberRow[]) {
    const list = membersByTeam.get(m.team_id) ?? [];
    list.push(m);
    membersByTeam.set(m.team_id, list);
  }

  const teams: Team[] = [];
  for (const t of teamRows as TeamRow[]) {
    const parsed = TeamSchema.safeParse({
      id: t.id,
      name: t.name,
      members: (membersByTeam.get(t.id) ?? []).map((m) => ({
        email: m.email,
        role: m.role,
      })),
    });
    if (!parsed.success) {
      return {
        ok: false,
        error: {
          code: "VALIDATION_ERROR",
          message: "Team data failed schema validation.",
        },
      };
    }
    teams.push(parsed.data);
  }

  return { ok: true, value: teams };
}

export async function getTeam(
  id: string,
  _baseDir?: string
): Promise<StoreResult<Team>> {
  void _baseDir;
  if (!isValidId(id)) {
    return {
      ok: false,
      error: { code: "INVALID_ID", message: `Invalid team ID "${id}".` },
    };
  }

  const clientResult = createSupabaseClient();
  if (!clientResult.ok) {
    return clientResult.result;
  }
  const client = clientResult.client;

  const [teamRes, membersRes] = await Promise.all([
    client.from("teams").select("id, name").eq("id", id).maybeSingle(),
    client
      .from("team_members")
      .select("team_id, email, role")
      .eq("team_id", id),
  ]);

  if (teamRes.error) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load team." },
    };
  }

  if (!teamRes.data) {
    return {
      ok: false,
      error: { code: "NOT_FOUND", message: `Team "${id}" was not found.` },
    };
  }

  if (membersRes.error) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load team members." },
    };
  }

  const teamRow = teamRes.data as TeamRow;
  const parsed = TeamSchema.safeParse({
    id: teamRow.id,
    name: teamRow.name,
    members: ((membersRes.data ?? []) as TeamMemberRow[]).map((m) => ({
      email: m.email,
      role: m.role,
    })),
  });
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Team data failed schema validation.",
      },
    };
  }

  return { ok: true, value: parsed.data };
}

export async function saveTeam(
  team: Team,
  _baseDir?: string
): Promise<StoreResult<Team>> {
  void _baseDir;
  if (!isValidId(team.id)) {
    return {
      ok: false,
      error: { code: "INVALID_ID", message: `Invalid team ID "${team.id}".` },
    };
  }

  const parsed = TeamSchema.safeParse(team);
  if (!parsed.success) {
    return {
      ok: false,
      error: {
        code: "VALIDATION_ERROR",
        message: "Team data failed schema validation.",
      },
    };
  }

  const clientResult = createSupabaseClient();
  if (!clientResult.ok) {
    return clientResult.result;
  }
  const client = clientResult.client;
  const now = new Date().toISOString();

  const { error: upsertError } = await client.from("teams").upsert(
    {
      id: parsed.data.id,
      name: parsed.data.name,
      updated_at: now,
    },
    { onConflict: "id" }
  );
  if (upsertError) {
    return {
      ok: false,
      error: { code: "WRITE_ERROR", message: "Failed to save team." },
    };
  }

  const { error: delMembersError } = await client
    .from("team_members")
    .delete()
    .eq("team_id", parsed.data.id);
  if (delMembersError) {
    return {
      ok: false,
      error: { code: "WRITE_ERROR", message: "Failed to update team members." },
    };
  }

  if (parsed.data.members.length > 0) {
    const memberRows = parsed.data.members.map((m) => ({
      team_id: parsed.data.id,
      email: m.email.toLowerCase(),
      role: m.role,
    }));
    const { error: insertError } = await client
      .from("team_members")
      .insert(memberRows);
    if (insertError) {
      return {
        ok: false,
        error: { code: "WRITE_ERROR", message: "Failed to save team members." },
      };
    }
  }

  return { ok: true, value: parsed.data };
}

export async function deleteTeam(
  id: string,
  _baseDir?: string
): Promise<StoreResult<true>> {
  void _baseDir;
  if (!isValidId(id)) {
    return {
      ok: false,
      error: { code: "INVALID_ID", message: `Invalid team ID "${id}".` },
    };
  }

  const clientResult = createSupabaseClient();
  if (!clientResult.ok) {
    return clientResult.result;
  }
  const client = clientResult.client;

  const { data: existing, error: fetchError } = await client
    .from("teams")
    .select("id")
    .eq("id", id)
    .maybeSingle();

  if (fetchError) {
    return {
      ok: false,
      error: { code: "WRITE_ERROR", message: "Failed to look up team." },
    };
  }

  if (!existing) {
    return {
      ok: false,
      error: { code: "NOT_FOUND", message: `Team "${id}" was not found.` },
    };
  }

  // Delete series_team_links before deleting the team.
  const { error: linksDelError } = await client
    .from("series_team_links")
    .delete()
    .eq("team_id", id);

  if (linksDelError) {
    return {
      ok: false,
      error: { code: "WRITE_ERROR", message: "Failed to remove team links." },
    };
  }

  const { error: teamDelError } = await client
    .from("teams")
    .delete()
    .eq("id", id);

  if (teamDelError) {
    return {
      ok: false,
      error: { code: "WRITE_ERROR", message: "Failed to delete team." },
    };
  }

  return { ok: true, value: true };
}
