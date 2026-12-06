"use client";

import { useEffect, useRef, useState } from "react";
import { Button } from "./Button";

export interface ProfileTeam {
  id: string;
  name: string;
  role: string;
}

interface ProfileMenuProps {
  email: string;
  teams: ProfileTeam[];
  signOutAction: () => Promise<void>;
}

export function ProfileMenu({
  email,
  teams,
  signOutAction,
}: ProfileMenuProps) {
  const [open, setOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function handleKeyDown(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        buttonRef.current?.focus();
      }
    }

    function handlePointerDown(event: MouseEvent) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    }

    document.addEventListener("keydown", handleKeyDown);
    document.addEventListener("mousedown", handlePointerDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      document.removeEventListener("mousedown", handlePointerDown);
    };
  }, [open]);

  const initial = email.trim().charAt(0).toUpperCase() || "?";

  return (
    <div ref={containerRef} className="relative">
      <button
        ref={buttonRef}
        type="button"
        aria-label="Account menu"
        aria-expanded={open}
        aria-haspopup="true"
        onClick={() => setOpen((prev) => !prev)}
        className="flex h-10 w-10 items-center justify-center rounded-full border border-cloud/50 bg-denim text-sm font-semibold text-cloud transition duration-150 ease-out hover:-translate-y-px hover:bg-denim-hover active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky focus-visible:ring-offset-2 focus-visible:ring-offset-denim motion-reduce:transition-none motion-reduce:hover:translate-y-0 motion-reduce:active:scale-100"
      >
        {initial}
      </button>

      {open && (
        <div className="absolute right-0 top-full z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] space-y-4 rounded-lg border border-mocha bg-surface p-4 text-cocoa shadow-sm">
          <div className="space-y-1">
            <p className="text-xs font-medium text-cocoa/80">Signed in as</p>
            <p className="break-all text-sm font-medium text-cocoa">{email}</p>
          </div>

          <div className="space-y-1.5 border-t border-mocha/30 pt-3">
            <p className="text-xs font-medium text-cocoa/80">Teams</p>
            {teams.length === 0 ? (
              <p className="text-sm text-cocoa/80">No teams yet.</p>
            ) : (
              <ul className="space-y-1.5">
                {teams.map((team) => (
                  <li
                    key={team.id}
                    className="flex items-baseline justify-between gap-2 text-sm text-cocoa"
                  >
                    <span className="min-w-0 break-words font-medium">
                      {team.name}
                    </span>
                    <span className="shrink-0 text-xs text-cocoa/80">
                      {team.role}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>

          <form action={signOutAction} className="border-t border-mocha/30 pt-3">
            <Button
              type="submit"
              variant="secondary"
              className="w-full py-1.5 text-sm focus-visible:!ring-offset-surface"
            >
              Sign out
            </Button>
          </form>
        </div>
      )}
    </div>
  );
}
