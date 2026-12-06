"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "./Button";

export function CreateTeamForm() {
  const router = useRouter();
  const [name, setName] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch("/api/teams", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name }),
      });

      const data = (await response.json()) as { error?: string };
      if (!response.ok) {
        setError(data.error ?? "Could not create team.");
        return;
      }

      setName("");
      router.refresh();
    } catch {
      setError("Network error while creating team.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div>
        <label
          htmlFor="team-name"
          className="block text-sm font-medium text-cocoa"
        >
          Team name
        </label>
        <div className="mt-1.5 flex flex-col gap-3 sm:flex-row">
          <input
            id="team-name"
            name="name"
            type="text"
            required
            maxLength={120}
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Tech"
            className="flex-1 rounded-md border border-mocha bg-surface px-3 py-2 text-[15px] text-cocoa placeholder:text-mocha focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
          />
          <Button type="submit" loading={loading} loadingLabel="Creating…">
            Create team
          </Button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-sm text-overdue">
          {error}
        </p>
      )}
    </form>
  );
}
