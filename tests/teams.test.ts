import { createServerClient } from "@supabase/ssr";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { POST as linkTeamRoute } from "../app/api/series/[seriesId]/teams/route";
import { DELETE as removeTeamMemberRoute } from "../app/api/teams/[teamId]/members/[email]/route";
import { requireAccess, requireTeamAccess } from "../lib/auth";
import type { Series, Team } from "../lib/schema";
import { getSeries, getTeam, listTeams, saveSeries, saveTeam } from "../lib/store";

vi.mock("@supabase/ssr", () => ({
  createServerClient: vi.fn(),
}));

vi.mock("next/headers", () => ({
  cookies: vi.fn().mockResolvedValue({
    getAll: () => [],
    set: vi.fn(),
  }),
}));

vi.mock("../lib/auth-admin", () => ({
  inviteOrFindUser: vi.fn(),
}));

vi.mock("../lib/store", () => ({
  getSeries: vi.fn(),
  saveSeries: vi.fn(),
  listTeams: vi.fn(),
  getTeam: vi.fn(),
  saveTeam: vi.fn(),
}));

const mockedCreateServerClient = vi.mocked(createServerClient);
const mockedGetSeries = vi.mocked(getSeries);
const mockedSaveSeries = vi.mocked(saveSeries);
const mockedListTeams = vi.mocked(listTeams);
const mockedGetTeam = vi.mocked(getTeam);
const mockedSaveTeam = vi.mocked(saveTeam);

function mockSessionEmail(email: string | null) {
  process.env.SUPABASE_URL = "https://example.supabase.co";
  process.env.SUPABASE_ANON_KEY = "test-anon-key";
  mockedCreateServerClient.mockReturnValueOnce({
    auth: {
      getUser: vi.fn().mockResolvedValueOnce({
        data: { user: email ? { email } : null },
        error: null,
      }),
    },
  } as never);
}

const techTeam: Team = {
  id: "team-tech",
  name: "Tech",
  members: [
    { email: "teamlead@example.com", role: "organizer" },
    { email: "dev@example.com", role: "member" },
  ],
};

const baseSeries: Series = {
  id: "series-1",
  name: "Tech Weekly",
  meetings: [],
  members: [
    { email: "org@example.com", role: "organizer" },
    { email: "sec@example.com", role: "secretary" },
  ],
  teamLinks: [],
};

describe("teams and series linking", () => {
  beforeEach(() => {
    mockedCreateServerClient.mockReset();
    mockedGetSeries.mockReset();
    mockedSaveSeries.mockReset();
    mockedListTeams.mockReset();
    mockedGetTeam.mockReset();
    mockedSaveTeam.mockReset();
  });

  it("POST /api/series/[seriesId]/teams returns 403 for non-organizer, 200 for organizer, and 404 for unknown team", async () => {
    // Non-organizer (secretary) -> 403
    mockSessionEmail("sec@example.com");
    mockedGetSeries.mockResolvedValueOnce({ ok: true, value: baseSeries });
    mockedListTeams.mockResolvedValueOnce({ ok: true, value: [techTeam] });

    const secRes = await linkTeamRoute(
      new Request("http://localhost:3000/api/series/series-1/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId: "team-tech", role: "member" }),
      }),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(secRes.status).toBe(403);

    // Organizer + unknown team -> 404
    mockSessionEmail("org@example.com");
    mockedGetSeries.mockResolvedValueOnce({ ok: true, value: baseSeries });
    mockedListTeams.mockResolvedValueOnce({ ok: true, value: [techTeam] });
    mockedGetTeam.mockResolvedValueOnce({
      ok: false,
      error: { code: "NOT_FOUND", message: "Team not found" },
    });

    const missingTeamRes = await linkTeamRoute(
      new Request("http://localhost:3000/api/series/series-1/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId: "unknown-team", role: "member" }),
      }),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(missingTeamRes.status).toBe(404);

    // Organizer + valid team -> 200
    mockSessionEmail("org@example.com");
    mockedGetSeries.mockResolvedValueOnce({ ok: true, value: baseSeries });
    mockedListTeams.mockResolvedValueOnce({ ok: true, value: [techTeam] });
    mockedGetTeam.mockResolvedValueOnce({ ok: true, value: techTeam });
    mockedSaveSeries.mockResolvedValueOnce({
      ok: true,
      value: {
        ...baseSeries,
        teamLinks: [{ teamId: "team-tech", role: "member" }],
      },
    });

    const okRes = await linkTeamRoute(
      new Request("http://localhost:3000/api/series/series-1/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId: "team-tech", role: "member" }),
      }),
      { params: Promise.resolve({ seriesId: "series-1" }) }
    );
    expect(okRes.status).toBe(200);
    const body = (await okRes.json()) as {
      teamLinks: Array<{ teamId: string; role: string }>;
    };
    expect(body.teamLinks).toEqual([{ teamId: "team-tech", role: "member" }]);
  });

  it("grants linked team role to a team member without direct series membership", async () => {
    const linkedSeries: Series = {
      ...baseSeries,
      teamLinks: [{ teamId: "team-tech", role: "member" }],
    };

    mockSessionEmail("dev@example.com");
    mockedGetSeries.mockResolvedValueOnce({ ok: true, value: linkedSeries });
    mockedListTeams.mockResolvedValueOnce({ ok: true, value: [techTeam] });

    const access = await requireAccess("series-1", "mark_done");
    expect(access.ok).toBe(true);
    if (access.ok) {
      expect(access.role).toBe("member");
    }
  });

  it("returns 409 when removing the last team organizer", async () => {
    mockSessionEmail("teamlead@example.com");
    mockedGetTeam.mockResolvedValueOnce({ ok: true, value: techTeam });

    const res = await removeTeamMemberRoute(
      new Request(
        "http://localhost:3000/api/teams/team-tech/members/teamlead%40example.com",
        { method: "DELETE" }
      ),
      {
        params: Promise.resolve({
          teamId: "team-tech",
          email: "teamlead@example.com",
        }),
      }
    );

    expect(res.status).toBe(409);
    expect(mockedSaveTeam).not.toHaveBeenCalled();

    mockSessionEmail("teamlead@example.com");
    mockedGetTeam.mockResolvedValueOnce({ ok: true, value: techTeam });
    const teamAccess = await requireTeamAccess("team-tech", true);
    expect(teamAccess.ok).toBe(true);
  });
});
