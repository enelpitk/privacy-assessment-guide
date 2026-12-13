import { renderToString } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: () => undefined, refresh: () => undefined }) }));

import { CollabProvider } from "@/components/form/collab";
import { StoreCtx } from "@/components/form/context";
import { Overview } from "@/components/form/Shell";
import { AssessmentStore } from "@/components/form/store";
import type { PageData } from "@/lib/types";
import { pageStub } from "./helpers";

function overview(over: { screeningStatus?: string; lifecycle?: string; path?: PageData["path"]; lastSubsection?: string | null }) {
  const base = pageStub();
  const page: PageData = {
    ...base,
    path: over.path ?? base.path,
    lastSubsection: over.lastSubsection === undefined ? null : over.lastSubsection,
    assessment: {
      ...base.assessment,
      screeningStatus: over.screeningStatus ?? base.assessment.screeningStatus,
      lifecycle: over.lifecycle ?? base.assessment.lifecycle,
    },
  };
  const store = new AssessmentStore(page);
  return renderToString(
    <StoreCtx.Provider value={{ store, page, navigate: async () => undefined }}>
      <CollabProvider page={page}>
        <Overview />
      </CollabProvider>
    </StoreCtx.Provider>,
  ).replace(/<!-- -->/g, "");
}

describe("overview: the main button follows where the work stands", () => {
  it("offers to start the pre-assessment only before the screening has been submitted", () => {
    const h = overview({ screeningStatus: "NOT_SUBMITTED", lifecycle: "DRAFT" });
    expect(h).toContain("Start with the pre-assessment (section 3)");
  });
  it("does not offer the pre-assessment once the screening is decided and the full assessment is in progress", () => {
    const h = overview({ screeningStatus: "DECIDED", lifecycle: "DRAFT", path: "FULL" });
    expect(h).not.toContain("Start with the pre-assessment");
    expect(h).toMatch(/Continue the full assessment: |Submit for full DPO review/);
  });
  it("points to Review and decisions while the screening is with the DPO", () => {
    const h = overview({ screeningStatus: "AWAITING_DPO", lifecycle: "DRAFT" });
    expect(h).not.toContain("Start with the pre-assessment");
    expect(h).toContain("The screening is with the DPO.");
    expect(h).toContain("Open Review and decisions");
  });
  it("points to Review and decisions during the DPO review and after finalisation", () => {
    expect(overview({ screeningStatus: "DECIDED", lifecycle: "IN_DPO_REVIEW", path: "FULL" })).toContain("The full assessment is with the DPO.");
    expect(overview({ screeningStatus: "DECIDED", lifecycle: "FINALISED", path: "FULL" })).toContain("This version is finalised.");
  });
});
