"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { MemberRole, TeamLink } from "@/lib/schema";
import { Button } from "./Button";

const ROLES: MemberRole[] = ["organizer", "secretary", "member", "viewer"];

export interface TeamOption {
  id: string;
  name: string;
}

interface SeriesTeamsPanelProps {
  seriesId: string;
  initialLinks: TeamLink[];
  availableTeams: TeamOption[];
  canLink: boolean;
}

export function SeriesTeamsPanel({
  seriesId,
  initialLinks,
  availableTeams,
  canLink,
}: SeriesTeamsPanelProps) {
  const router = useRouter();
  const [links, setLinks] = useState<TeamLink[]>(initialLinks);
  const [teamId, setTeamId] = useState<string>(availableTeams[0]?.id ?? "");
  const [role, setRole] = useState<MemberRole>("member");
  const [loading, setLoading] = useState(false);
  const [unlinkingId, setUnlinkingId] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const teamNameById = new Map(availableTeams.map((t) => [t.id, t.name]));

  async function handleLink(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading || !teamId) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/series/${seriesId}/teams`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ teamId, role }),
      });

      const data = (await response.json()) as {
        teamLinks?: TeamLink[];
        error?: string;
      };

      if (!response.ok || !data.teamLinks) {
        setError(data.error ?? "Could not link team.");
        return;
      }

      setLinks(data.teamLinks);
      router.refresh();
    } catch {
      setError("Network error while linking team.");
    } finally {
      setLoading(false);
    }
  }

  async function handleUnlink(targetTeamId: string) {
    if (unlinkingId !== null) return;

    setUnlinkingId(targetTeamId);
    setError(null);

    try {
      const response = await fetch(
        `/api/series/${seriesId}/teams/${targetTeamId}`,
        { method: "DELETE" }
      );
      const data = (await response.json()) as {
        teamLinks?: TeamLink[];
        error?: string;
      };

      if (!response.ok || !data.teamLinks) {
        setError(data.error ?? "Could not unlink team.");
        return;
      }

      setLinks(data.teamLinks);
      router.refresh();
    } catch {
      setError("Network error while unlinking team.");
    } finally {
      setUnlinkingId(null);
    }
  }

  return (
    <section aria-labelledby="series-teams-heading" className="space-y-4">
      <h2
        id="series-teams-heading"
        className="text-lg font-semibold text-cocoa"
      >
        Teams
      </h2>

      {canLink && (
        <form
          onSubmit={handleLink}
          className="space-y-3 rounded-lg border border-mocha/40 bg-surface p-5"
        >
          {availableTeams.length === 0 ? (
            <p className="text-sm text-cocoa/80">
              No teams available to link yet. Create a team on the home page.
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end">
              <div>
                <label
                  htmlFor="link-team-id"
                  className="block text-sm font-medium text-cocoa"
                >
                  Team
                </label>
                <select
                  id="link-team-id"
                  name="teamId"
                  value={teamId}
                  onChange={(e) => setTeamId(e.target.value)}
                  className="mt-1.5 w-full rounded-md border border-mocha bg-surface px-3 py-2 text-[15px] text-cocoa focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  {availableTeams.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label
                  htmlFor="link-team-role"
                  className="block text-sm font-medium text-cocoa"
                >
                  Role
                </label>
                <select
                  id="link-team-role"
                  name="role"
                  value={role}
                  onChange={(e) => setRole(e.target.value as MemberRole)}
                  className="mt-1.5 w-full rounded-md border border-mocha bg-surface px-3 py-2 text-[15px] text-cocoa focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  {ROLES.map((r) => (
                    <option key={r} value={r}>
                      {r}
                    </option>
                  ))}
                </select>
              </div>

              <Button type="submit" loading={loading} loadingLabel="Linking…">
                Link team
              </Button>
            </div>
          )}

          {error && (
            <p role="alert" className="text-sm text-overdue">
              {error}
            </p>
          )}
        </form>
      )}

      {links.length === 0 ? (
        <p className="rounded-lg border border-mocha/40 bg-surface p-5 text-[15px] text-cocoa">
          No teams linked to this series.
        </p>
      ) : (
        <ul className="divide-y divide-mocha/20 rounded-lg border border-mocha/40 bg-surface">
          {links.map((link) => (
            <li
              key={link.teamId}
              className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
            >
              <span className="font-medium text-cocoa">
                {teamNameById.get(link.teamId) ?? link.teamId}
              </span>
              <div className="flex items-center gap-3">
                <span className="rounded border border-mocha px-2 py-0.5 text-xs font-medium text-cocoa">
                  {link.role}
                </span>
                {canLink && (
                  <Button
                    type="button"
                    variant="ghost"
                    loading={unlinkingId === link.teamId}
                    loadingLabel="Unlinking…"
                    disabled={unlinkingId !== null}
                    onClick={() => handleUnlink(link.teamId)}
                    className="px-2 py-1 text-xs"
                  >
                    Unlink
                  </Button>
                )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
