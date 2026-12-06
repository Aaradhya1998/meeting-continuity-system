"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "./Button";

interface AddMeetingFormProps {
  seriesId: string;
}

export function AddMeetingForm({ seriesId }: AddMeetingFormProps) {
  const router = useRouter();
  const [title, setTitle] = useState("");
  const [date, setDate] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loading) return;

    setLoading(true);
    setError(null);

    try {
      const response = await fetch(`/api/series/${seriesId}/meetings`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, date }),
      });
      const data = (await response.json()) as { error?: string };

      if (!response.ok) {
        setError(data.error ?? "Could not add meeting.");
        return;
      }

      setTitle("");
      setDate("");
      router.refresh();
    } catch {
      setError("Network error while adding meeting.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className="space-y-3">
      <div className="grid gap-3 sm:grid-cols-[1fr_180px_auto] sm:items-end">
        <div>
          <label
            htmlFor="meeting-title"
            className="block text-sm font-medium text-[#4A3028]"
          >
            Meeting title
          </label>
          <input
            id="meeting-title"
            name="title"
            type="text"
            required
            maxLength={200}
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Sprint 14 Review"
            className="mt-1.5 w-full rounded-md border border-[#967060] bg-[#F3FAFF] px-3 py-2 text-[15px] text-[#4A3028] placeholder:text-[#967060] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
          />
        </div>

        <div>
          <label
            htmlFor="meeting-date"
            className="block text-sm font-medium text-[#4A3028]"
          >
            Date
          </label>
          <input
            id="meeting-date"
            name="date"
            type="date"
            required
            value={date}
            onChange={(e) => setDate(e.target.value)}
            className="mt-1.5 w-full rounded-md border border-[#967060] bg-[#F3FAFF] px-3 py-2 text-[15px] text-[#4A3028] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#A9D8FF] focus-visible:ring-offset-2 focus-visible:ring-offset-[#F3FAFF]"
          />
        </div>

        <Button type="submit" loading={loading} loadingLabel="Adding…">
          Add meeting
        </Button>
      </div>

      {error && (
        <p role="alert" className="text-sm text-[#B91C1C]">
          {error}
        </p>
      )}
    </form>
  );
}
