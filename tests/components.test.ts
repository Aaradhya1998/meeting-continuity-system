import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";
import LoginPage from "../app/login/page";
import { AgendaList } from "../components/AgendaList";
import { ReconcileReview } from "../components/ReconcileReview";
import { TranscriptEditor } from "../components/TranscriptEditor";

vi.mock("../app/actions/auth", () => ({
  signInWithPasswordAction: vi.fn(),
  forgotPasswordAction: vi.fn(),
}));

vi.mock("next/navigation", () => ({
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

describe("accessibility and component markup", () => {
  it("renders LoginPage with explicit labels for email, password, and reset inputs", () => {
    const html = renderToStaticMarkup(
      createElement(LoginPage, {
        searchParams: Promise.resolve({}),
      })
    );

    expect(html).toContain('for="login-email"');
    expect(html).toContain('id="login-email"');
    expect(html).toContain('for="login-password"');
    expect(html).toContain('id="login-password"');
    expect(html).toContain('for="reset-email"');
    expect(html).toContain('id="reset-email"');
    expect(html).toContain("Sign in");
  });

  it("renders TranscriptEditor with numbered transcript lines and Save transcript button", () => {
    const html = renderToStaticMarkup(
      createElement(TranscriptEditor, {
        seriesId: "s-1",
        meetingId: "m-1",
        initialLines: [
          { line: 1, text: "Alice: Ship the checklist." },
          { line: 2, text: "Bob: I will publish notes." },
        ],
      })
    );

    expect(html).toContain("Save transcript");
    expect(html).toContain('id="L1"');
    expect(html).toContain('id="L2"');
    expect(html).toContain("Alice: Ship the checklist.");
    expect(html).toContain("Bob: I will publish notes.");
  });

  it("renders AgendaList with item text, owner fallback, and Mark done button", () => {
    const html = renderToStaticMarkup(
      createElement(AgendaList, {
        seriesId: "s-1",
        initialEntries: [
          {
            id: "item-1",
            meetingId: "m-1",
            meetingTitle: "Kickoff",
            type: "action",
            text: "Publish onboarding guide",
            owner: null,
            dueDate: null,
            firstSeenDate: "2026-11-05",
            ageDays: 7,
            flags: ["needs_owner", "no_due_date", "carried"],
          },
        ],
      })
    );

    expect(html).toContain("Publish onboarding guide");
    expect(html).toContain("No owner");
    expect(html).toContain("Mark done");
  });

  it("renders ReconcileReview with Confirm and Dismiss controls", () => {
    const html = renderToStaticMarkup(
      createElement(ReconcileReview, {
        seriesId: "s-1",
        reversals: [
          {
            earlierItemId: "d-1",
            earlierMeetingId: "m-1",
            earlierMeetingTitle: "M1",
            earlierMeetingDate: "2026-11-03",
            earlierText: "Move to three-week sprints.",
            earlierSourceLines: [2],
            laterItemId: "d-2",
            laterMeetingId: "m-2",
            laterMeetingTitle: "M2",
            laterMeetingDate: "2026-11-17",
            laterText: "Go back to two-week sprints.",
            laterSourceLines: [4],
          },
        ],
        closures: [],
      })
    );

    expect(html).toContain("Possible reversal");
    expect(html).toContain("Confirm");
    expect(html).toContain("Dismiss");
  });
});
