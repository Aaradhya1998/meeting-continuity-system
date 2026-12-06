"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { MemberRole, SeriesMember } from "@/lib/schema";
import { Button } from "./Button";

const ROLES: MemberRole[] = ["organizer", "secretary", "member", "viewer"];

interface TeamMembersPanelProps {
  teamId: string;
  initialMembers: SeriesMember[];
  isOrganizer: boolean;
}

export function TeamMembersPanel({
  teamId,
  initialMembers,
  isOrganizer,
}: TeamMembersPanelProps) {
  const router = useRouter();
  const [members, setMembers] = useState<SeriesMember[]>(initialMembers);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("member");
  const [loading, setLoading] = useState(false);
  const [removingEmail, setRemovingEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/teams/${teamId}/members`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ email, role }),
      });

      const data = (await response.json()) as {
        members?: SeriesMember[];
        created?: boolean;
        error?: string;
      };

      if (!response.ok || !data.members) {
        setError(data.error ?? "Could not update team member.");
        return;
      }

      setMembers(data.members);
      setEmail("");
      setNotice(data.created ? "Invite sent" : "Membership added");
      router.refresh();
    } catch {
      setError("Network error while updating team member.");
    } finally {
      setLoading(false);
    }
  }

  async function handleRemove(memberEmail: string) {
    if (removingEmail !== null) return;

    setRemovingEmail(memberEmail);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(
        `/api/teams/${teamId}/members/${encodeURIComponent(memberEmail)}`,
        { method: "DELETE" }
      );
      const data = (await response.json()) as {
        members?: SeriesMember[];
        error?: string;
      };

      if (!response.ok || !data.members) {
        setError(data.error ?? "Could not remove member.");
        return;
      }

      setMembers(data.members);
      router.refresh();
    } catch {
      setError("Network error while removing member.");
    } finally {
      setRemovingEmail(null);
    }
  }

  return (
    <section aria-labelledby="team-members-heading" className="space-y-4">
      <h2
        id="team-members-heading"
        className="text-lg font-semibold text-cocoa"
      >
        Members
      </h2>

      {isOrganizer && (
        <form
          onSubmit={handleSubmit}
          className="space-y-3 rounded-lg border border-mocha/40 bg-surface p-5"
        >
          <div className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end">
            <div>
              <label
                htmlFor="team-member-email"
                className="block text-sm font-medium text-cocoa"
              >
                Email
              </label>
              <input
                id="team-member-email"
                name="email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="teammate@example.com"
                className="mt-1.5 w-full rounded-md border border-mocha bg-surface px-3 py-2 text-[15px] text-cocoa placeholder:text-mocha focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
              />
            </div>

            <div>
              <label
                htmlFor="team-member-role"
                className="block text-sm font-medium text-cocoa"
              >
                Role
              </label>
              <select
                id="team-member-role"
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

            <Button type="submit" loading={loading} loadingLabel="Saving…">
              Add member
            </Button>
          </div>

          {notice && (
            <p className="text-sm font-medium text-denim">{notice}</p>
          )}

          {error && (
            <p role="alert" className="text-sm text-overdue">
              {error}
            </p>
          )}
        </form>
      )}

      {!isOrganizer && error && (
        <p role="alert" className="text-sm text-overdue">
          {error}
        </p>
      )}

      {members.length === 0 ? (
        <p className="rounded-lg border border-mocha/40 bg-surface p-5 text-[15px] text-cocoa">
          No members in this team yet.
        </p>
      ) : (
        <ul className="divide-y divide-mocha/20 rounded-lg border border-mocha/40 bg-surface">
          {members.map((member) => (
            <li
              key={member.email}
              className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
            >
              <span className="text-cocoa">{member.email}</span>
              <div className="flex items-center gap-3">
                <span className="rounded border border-mocha px-2 py-0.5 text-xs font-medium text-cocoa">
                  {member.role}
                </span>
                {isOrganizer && (
                  <Button
                    type="button"
                    variant="ghost"
                    loading={removingEmail === member.email}
                    loadingLabel="Removing…"
                    disabled={removingEmail !== null}
                    onClick={() => handleRemove(member.email)}
                    className="px-2 py-1 text-xs"
                  >
                    Remove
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
