"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import type { MemberRole, SeriesMember } from "@/lib/schema";
import { Button } from "./Button";

const ROLES: MemberRole[] = ["organizer", "secretary", "member", "viewer"];

interface MembersPanelProps {
  seriesId: string;
  initialMembers: SeriesMember[];
}

export function MembersPanel({
  seriesId,
  initialMembers,
}: MembersPanelProps) {
  const router = useRouter();
  const [members, setMembers] = useState<SeriesMember[]>(initialMembers);
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("member");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);
    setNotice(null);

    try {
      const response = await fetch(`/api/series/${seriesId}/members`, {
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
        setError(data.error ?? "Could not update member.");
        return;
      }

      setMembers(data.members);
      setEmail("");
      setNotice(data.created ? "Invite sent" : "Membership added");
      router.refresh();
    } catch {
      setError("Network error while updating member.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <section aria-labelledby="members-heading" className="space-y-4">
      <h2 id="members-heading" className="text-lg font-semibold text-cocoa">
        Members
      </h2>

      <form
        onSubmit={handleSubmit}
        className="space-y-3 rounded-lg border border-mocha/40 bg-surface p-5"
      >
        <div className="grid gap-3 sm:grid-cols-[1fr_160px_auto] sm:items-end">
          <div>
            <label
              htmlFor="member-email"
              className="block text-sm font-medium text-cocoa"
            >
              Email
            </label>
            <input
              id="member-email"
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
              htmlFor="member-role"
              className="block text-sm font-medium text-cocoa"
            >
              Role
            </label>
            <select
              id="member-role"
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

      {members.length === 0 ? (
        <p className="rounded-lg border border-mocha/40 bg-surface p-5 text-[15px] text-cocoa">
          No members listed yet.
        </p>
      ) : (
        <ul className="divide-y divide-mocha/20 rounded-lg border border-mocha/40 bg-surface">
          {members.map((member) => (
            <li
              key={member.email}
              className="flex flex-wrap items-center justify-between gap-2 px-5 py-3 text-sm"
            >
              <span className="text-cocoa">{member.email}</span>
              <span className="rounded border border-mocha px-2 py-0.5 text-xs font-medium text-cocoa">
                {member.role}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
