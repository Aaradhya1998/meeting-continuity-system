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
import type { StoreResult } from "./store-json";

interface SeriesRow {
  id: string;
  name: string;
}

interface MeetingRow {
  id: string;
  series_id: string;
  title: string;
  date: string;
  status: string;
  transcript_lines: unknown;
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
  itemRows: ItemRow[],
  memberRows: MemberRow[],
  teamLinkRows: TeamLinkRow[]
): unknown {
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

  const meetings = meetingRows.map((m) => ({
    id: m.id,
    date: m.date,
    title: m.title,
    transcriptLines: m.transcript_lines,
    items: itemsByMeeting.get(m.id) ?? [],
    status: m.status,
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
  };
}

export async function readStore(
  _baseDir?: string
): Promise<StoreResult<Store>> {
  const seriesResult = await listSeries();
  if (!seriesResult.ok) {
    return seriesResult;
  }

  const teamsResult = await listTeams();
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
  const client = clientResult.client;

  const { data: seriesRow, error: seriesError } = await client
    .from("series")
    .select("id, name")
    .eq("id", id)
    .maybeSingle();

  if (seriesError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load series." },
    };
  }

  if (!seriesRow) {
    return {
      ok: false,
      error: { code: "NOT_FOUND", message: `Series "${id}" was not found.` },
    };
  }

  const { data: meetingRows, error: meetingsError } = await client
    .from("meetings")
    .select("id, series_id, title, date, status, transcript_lines")
    .eq("series_id", id)
    .order("date", { ascending: true });

  if (meetingsError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load meetings." },
    };
  }

  const meetingIds = (meetingRows ?? []).map((m) => String(m.id));
  let itemRows: ItemRow[] = [];

  if (meetingIds.length > 0) {
    const { data: fetchedItems, error: itemsError } = await client
      .from("items")
      .select(
        "id, meeting_id, type, text, owner, due_date, source_lines, link_status, flags, status, first_seen_meeting_id, superseded_by, superseded_meeting_id, suggested_done_by"
      )
      .in("meeting_id", meetingIds);

    if (itemsError) {
      return {
        ok: false,
        error: { code: "READ_ERROR", message: "Failed to load items." },
      };
    }
    itemRows = (fetchedItems ?? []) as ItemRow[];
  }

  const { data: memberRows, error: membersError } = await client
    .from("series_members")
    .select("series_id, email, role")
    .eq("series_id", id);

  if (membersError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load members." },
    };
  }

  const { data: teamLinkRows, error: linksError } = await client
    .from("series_team_links")
    .select("series_id, team_id, role")
    .eq("series_id", id);

  if (linksError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load team links." },
    };
  }

  const assembled = assembleSeries(
    seriesRow as SeriesRow,
    (meetingRows ?? []) as MeetingRow[],
    itemRows,
    (memberRows ?? []) as MemberRow[],
    (teamLinkRows ?? []) as TeamLinkRow[]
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

async function syncMeetings(
  client: SupabaseClient,
  seriesId: string,
  meetings: Meeting[],
  now: string
): Promise<StoreResult<true>> {
  const { data: existingMeetings, error: listError } = await client
    .from("meetings")
    .select("id")
    .eq("series_id", seriesId);

  if (listError) {
    return {
      ok: false,
      error: { code: "WRITE_ERROR", message: "Failed to read meetings." },
    };
  }

  const keepIds = new Set(meetings.map((m) => m.id));
  const deleteIds = (existingMeetings ?? [])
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

  if (meetings.length > 0) {
    const meetingRows = meetings.map((m) => ({
      id: m.id,
      series_id: seriesId,
      title: m.title,
      date: m.date,
      status: m.status,
      transcript_lines: m.transcriptLines,
      updated_at: now,
    }));

    const { error: upsertError } = await client
      .from("meetings")
      .upsert(meetingRows, { onConflict: "id" });

    if (upsertError) {
      return {
        ok: false,
        error: { code: "WRITE_ERROR", message: "Failed to save meetings." },
      };
    }
  }

  return { ok: true, value: true };
}

async function syncItems(
  client: SupabaseClient,
  meetings: Meeting[],
  now: string
): Promise<StoreResult<true>> {
  for (const meeting of meetings) {
    const { data: existingItems, error: listError } = await client
      .from("items")
      .select("id")
      .eq("meeting_id", meeting.id);

    if (listError) {
      return {
        ok: false,
        error: { code: "WRITE_ERROR", message: "Failed to read items." },
      };
    }

    const keepIds = new Set(meeting.items.map((item: Item) => item.id));
    const deleteIds = (existingItems ?? [])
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

    if (meeting.items.length > 0) {
      const itemRows = meeting.items.map((item: Item) => ({
        id: item.id,
        meeting_id: meeting.id,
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

      const { error: upsertError } = await client
        .from("items")
        .upsert(itemRows, { onConflict: "id" });

      if (upsertError) {
        return {
          ok: false,
          error: { code: "WRITE_ERROR", message: "Failed to save items." },
        };
      }
    }
  }

  return { ok: true, value: true };
}

async function syncMembers(
  client: SupabaseClient,
  seriesId: string,
  members: Series["members"]
): Promise<StoreResult<true>> {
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
  teamLinks: Series["teamLinks"]
): Promise<StoreResult<true>> {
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
  _baseDir?: string
): Promise<StoreResult<Series>> {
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
  const now = new Date().toISOString();

  // Order: series -> meetings -> items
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

  const meetingsResult = await syncMeetings(
    client,
    parsedSeries.data.id,
    parsedSeries.data.meetings,
    now
  );
  if (!meetingsResult.ok) {
    return meetingsResult;
  }

  const itemsResult = await syncItems(client, parsedSeries.data.meetings, now);
  if (!itemsResult.ok) {
    return itemsResult;
  }

  const membersResult = await syncMembers(
    client,
    parsedSeries.data.id,
    parsedSeries.data.members
  );
  if (!membersResult.ok) {
    return membersResult;
  }

  const linksResult = await syncTeamLinks(
    client,
    parsedSeries.data.id,
    parsedSeries.data.teamLinks
  );
  if (!linksResult.ok) {
    return linksResult;
  }

  return { ok: true, value: parsedSeries.data };
}

export async function listSeries(
  _baseDir?: string
): Promise<StoreResult<Series[]>> {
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
  const { data: meetingRows, error: meetingsError } = await client
    .from("meetings")
    .select("id, series_id, title, date, status, transcript_lines")
    .in("series_id", seriesIds)
    .order("date", { ascending: true });

  if (meetingsError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load meetings." },
    };
  }

  const meetingIds = (meetingRows ?? []).map((m) => String(m.id));
  let itemRows: ItemRow[] = [];

  if (meetingIds.length > 0) {
    const { data: fetchedItems, error: itemsError } = await client
      .from("items")
      .select(
        "id, meeting_id, type, text, owner, due_date, source_lines, link_status, flags, status, first_seen_meeting_id, superseded_by, superseded_meeting_id, suggested_done_by"
      )
      .in("meeting_id", meetingIds);

    if (itemsError) {
      return {
        ok: false,
        error: { code: "READ_ERROR", message: "Failed to load items." },
      };
    }
    itemRows = (fetchedItems ?? []) as ItemRow[];
  }

  const { data: memberRows, error: membersError } = await client
    .from("series_members")
    .select("series_id, email, role")
    .in("series_id", seriesIds);

  if (membersError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load members." },
    };
  }

  const { data: teamLinkRows, error: linksError } = await client
    .from("series_team_links")
    .select("series_id, team_id, role")
    .in("series_id", seriesIds);

  if (linksError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load team links." },
    };
  }

  const meetingsBySeries = new Map<string, MeetingRow[]>();
  for (const m of (meetingRows ?? []) as MeetingRow[]) {
    const list = meetingsBySeries.get(m.series_id) ?? [];
    list.push(m);
    meetingsBySeries.set(m.series_id, list);
  }

  const membersBySeries = new Map<string, MemberRow[]>();
  for (const mem of (memberRows ?? []) as MemberRow[]) {
    const list = membersBySeries.get(mem.series_id) ?? [];
    list.push(mem);
    membersBySeries.set(mem.series_id, list);
  }

  const linksBySeries = new Map<string, TeamLinkRow[]>();
  for (const link of (teamLinkRows ?? []) as TeamLinkRow[]) {
    const list = linksBySeries.get(link.series_id) ?? [];
    list.push(link);
    linksBySeries.set(link.series_id, list);
  }

  const assembledList: Series[] = [];
  for (const s of seriesRows as SeriesRow[]) {
    const assembled = assembleSeries(
      s,
      meetingsBySeries.get(s.id) ?? [],
      itemRows,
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

  const { data: teamRow, error: teamError } = await client
    .from("teams")
    .select("id, name")
    .eq("id", id)
    .maybeSingle();

  if (teamError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load team." },
    };
  }

  if (!teamRow) {
    return {
      ok: false,
      error: { code: "NOT_FOUND", message: `Team "${id}" was not found.` },
    };
  }

  const { data: memberRows, error: membersError } = await client
    .from("team_members")
    .select("team_id, email, role")
    .eq("team_id", id);

  if (membersError) {
    return {
      ok: false,
      error: { code: "READ_ERROR", message: "Failed to load team members." },
    };
  }

  const parsed = TeamSchema.safeParse({
    id: (teamRow as TeamRow).id,
    name: (teamRow as TeamRow).name,
    members: ((memberRows ?? []) as TeamMemberRow[]).map((m) => ({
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
