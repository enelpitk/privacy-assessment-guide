import { renderToString } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { SUBSECTIONS, collectionIndex, fieldIndex } from "@/content";
import { StoreCtx } from "@/components/form/context";
import { CollabProvider } from "@/components/form/collab";
import { AssessmentStore } from "@/components/form/store";
import { SubsectionForm } from "@/components/form/SubsectionForm";
import { pageStub } from "./helpers";
import type { PageData } from "@/lib/types";

function render(sub: string, page: PageData) {
  const store = new AssessmentStore(page);
  return renderToString(
    <StoreCtx.Provider value={{ store, page, navigate: async () => undefined }}>
      <CollabProvider page={page}>
        <SubsectionForm subsectionId={sub} />
      </CollabProvider>
    </StoreCtx.Provider>,
  );
}

/** One record in every top-level collection, so repeatable cards are rendered too. */
function pageWithRecords(): PageData {
  const records: PageData["records"] = [];
  let n = 0;
  for (const [id, loc] of collectionIndex) {
    if (loc.parent) continue;
    records.push({ id: `r${n++}`, collection: id, parentId: null, ordering: 0, revision: 1 });
  }
  for (const [id, loc] of collectionIndex) {
    if (!loc.parent) continue;
    const parent = records.find((r) => r.collection === loc.parent);
    if (parent) records.push({ id: `r${n++}`, collection: id, parentId: parent.id, ordering: 0, revision: 1 });
  }
  return pageStub({
    records,
    fields: {
      "F.applies|": { value: "YES", state: "ANSWERED", rationale: null, revision: 1, editorName: "Alex Rowan", lastEditedAt: "2026-11-07T10:00:00.000Z" },
      "E.sc.applies|": { value: "YES", state: "ANSWERED", rationale: null, revision: 1, editorName: "Alex Rowan", lastEditedAt: "2026-11-07T10:00:00.000Z" },
      "E.sec.applies|": { value: "YES", state: "ANSWERED", rationale: null, revision: 1, editorName: "Alex Rowan", lastEditedAt: "2026-11-07T10:00:00.000Z" },
      "G.external.status|": { value: "YES", state: "ANSWERED", rationale: null, revision: 1, editorName: "Alex Rowan", lastEditedAt: "2026-11-07T10:00:00.000Z" },
    },
  });
}

describe("render smoke test: every subsection renders", () => {
  it("renders all subsections on an empty assessment", () => {
    for (const sub of SUBSECTIONS) {
      const html = render(sub.id, pageStub());
      expect(html, sub.id).toContain(sub.title);
    }
  });

  it("renders all subsections with repeatable records present", () => {
    for (const sub of SUBSECTIONS) {
      const html = render(sub.id, pageWithRecords());
      expect(html, sub.id).toContain(sub.title);
    }
  });

  it("renders as read-only for a DPO (no edit controls for owner answers)", () => {
    const page = pageStub({ actor: { id: "d1", roles: ["DPO"] } });
    const html = render("A1", page);
    expect(html).toContain("You can read this section but not edit it");
    expect(html).toMatch(/disabled=""/);
  });

  it("shows no red validation errors on an empty form", () => {
    const html = render("A2", pageStub());
    expect(html).not.toContain('role="alert"');
  });

  it("states what is pending rather than implying it works", () => {
    expect(render("C8", pageStub())).not.toContain("Coming in Stage 3"); // implemented in Stage 3
    // recorded decisions are now real workflow panels, not placeholders
    for (const sub of ["C9", "K1", "K4"]) {
      const html = render(sub, pageStub());
      expect(html, sub).not.toContain("Pending");
      expect(html, sub).toContain("Loading review status");
    }
  });

  it("shows the original question and the inverted-Yes explanation for necessity question 2", () => {
    const html = render("I1", pageStub());
    expect(html).toContain("Could the same purpose be achieved in a way that interferes less with individuals’ privacy?");
    expect(html).toContain("a less intrusive way DOES exist");
  });
});

describe("progressive disclosure", () => {
  it("hides the assessment identifier in the questionnaire view", () => {
    const html = render("A1", pageStub());
    expect(html).not.toContain("DPIA-2026-0001");
    expect(html).not.toContain("Assessment identifier");
    expect(html).not.toContain("Generated automatically");
  });

  it("moves guidance, examples and original wording behind a labelled control, but keeps them in the page", () => {
    const html = render("A1", pageStub());
    expect(html).toContain("Guidance");
    expect(html).toMatch(/<details[^>]*>(?:(?!<\/details>)[\s\S])*Example \(guidance, not your answer\)(?:(?!<\/details>)[\s\S])*<\/details>/);
    expect(html).toContain("What should my answer include?");
    expect(html).toContain("About this section");
    // the short inline hint for the name field is inside the control, not in the visible form
    const visible = html.replace(/<details[\s\S]*?<\/details>/g, "");
    expect(html).toContain("A short, recognisable name");
    expect(visible).not.toContain("A short, recognisable name");
  });

  it("keeps essential qualifications visible outside the guidance control", () => {
    const html = render("E1", pageWithRecords());
    const visible = html.replace(/<details[\s\S]*?<\/details>/g, "");
    expect(visible).toContain("Select every basis that applies");
  });

  it("does not repeat the subsection description under the heading", () => {
    const html = render("A2", pageStub());
    const visible = html.replace(/<details[\s\S]*?<\/details>/g, "");
    expect(visible).not.toContain("Why a DPIA is being done and what has changed, if anything.");
  });

  it("replaces the permanent status dropdown with an 'Answer options' control", () => {
    const html = render("C3", pageStub());
    expect(html).not.toContain("Answer normally");
    expect(html).not.toContain("Answer status");
    expect(html).toContain("Answer options");
  });

  it("keeps a selected 'Not sure' state visible and changeable", () => {
    const page = pageStub({
      fields: { "C.q3|": { value: null, state: "NOT_SURE", rationale: null, revision: 1, editorName: "Alex Rowan", lastEditedAt: "2026-11-07T10:00:00.000Z" } },
    });
    const html = render("C3", page);
    const visible = html.replace(/<details[\s\S]*?<\/details>/g, "");
    expect(visible).toContain("Not sure — I need help");
    expect(visible).toContain("unresolved, not “No”");
    expect(html).toContain("Answer options");
  });

  it("shows no routine 'Saved' badge or 'Last edited by' text, even when the data exists", () => {
    const page = pageStub({
      fields: { "A.description|": { value: "x", state: "ANSWERED", rationale: null, revision: 2, editorName: "Priya Nandi", lastEditedAt: "2026-11-07T10:00:00.000Z" } },
    });
    const html = render("A1", page).replace(/<!-- -->/g, "");
    expect(html).not.toContain("Last edited by");
    expect(html).not.toContain("Edit details");
    expect(html).not.toContain("Priya Nandi");
    expect(html).not.toContain("Nothing saved yet");
  });

  it("does not render an Owner item in the questionnaire", () => {
    const html = render("A1", pageStub());
    expect(html).not.toContain("process, system or service owner");
    expect(html).not.toContain("Pending");
  });

  it("shows no input controls for recorded decisions inside the questionnaire", () => {
    for (const sub of ["C9", "K1", "K4"]) {
      const html = render(sub, pageStub());
      expect(html, sub).not.toContain("<textarea");
      expect(html, sub).not.toContain('type="radio"');
    }
  });
});

describe("visible numbering", () => {
  it("shows 1-11 and 1.1 style labels, never 'Stage' or letters, in headings and navigation text", () => {
    const html = render("A1", pageStub()).replace(/<!-- -->/g, "");
    expect(html).toContain("1. General information");
    expect(html).toContain("1.1 Processing");
    expect(html).not.toMatch(/Stage [A-K]\b/);
    const c9 = render("C9", pageStub()).replace(/<!-- -->/g, "");
    expect(c9).toContain("3. Pre-assessment");
    expect(c9).toContain("3.10 DPO screening decision");
    expect(c9).not.toContain("C9 ·");
  });
});

describe("1 Processing and Reason: no answer options", () => {
  it("has no Answer options anywhere in 1.1 and 1.2 but keeps the inputs", () => {
    for (const sub of ["A1", "A2"]) {
      const html = render(sub, pageStub());
      expect(html, sub).not.toContain("Answer options");
      expect(html, sub).not.toContain("Complete later");
    }
    expect(render("A1", pageStub())).toContain("Name of the processing");
    expect(render("A1", pageStub())).toContain("General description - brief summary of what the processing involves");
  });
  it("1.2 has no 'About this section' panel; its text is a collapsed 'Guidance' directly under the section heading", () => {
    const html = render("A2", pageStub()).replace(/<!-- -->/g, "");
    expect(html).not.toContain("About this section");
    expect(html).not.toContain("aria-label=\"About this section\"");
    const m = /<details([^>]*)><summary[^>]*>Guidance<\/summary><div[^>]*><p>([^<]*)<\/p>/.exec(html);
    expect(m).not.toBeNull();
    expect(m![1]).not.toContain("open"); // collapsed by default
    expect(m![2]).toBe("Why a DPIA is being done and what has changed, if anything.");
    const at = html.indexOf(">Guidance<");
    expect(at).toBeGreaterThan(html.indexOf("Reason for the assessment"));
    expect(at).toBeLessThan(html.indexOf("Reason for the DPIA"));
    expect((html.match(/>Guidance</g) ?? []).length).toBeGreaterThanOrEqual(1);
  });
  it("other sections keep their 'About this section' panel (1.1 and 3.2 are unchanged)", () => {
    expect(render("A1", pageStub())).toContain("About this section");
    expect(render("C1", pageStub())).toContain("About this section");
  });
  it("removes 'Select all that apply' and the manual-entry sentence but keeps the previous reference field", () => {
    const html = render("A2", pageStub());
    expect(html).not.toContain("Select all that apply");
    expect(html).not.toContain("Existing assessments are entered manually");
    expect(html).toContain("Previous assessment reference");
    expect(html).toContain("Mandated by law");
  });
});

describe("2.1 Controllers", () => {
  const page = () =>
    pageStub({
      records: [{ id: "c1", collection: "B.ctrl", parentId: null, ordering: 0, revision: 1 }],
      entities: [
        { id: "e1", kind: "PARTY", name: "Harbour Bank", revision: 1 },
        { id: "e2", kind: "PARTY", name: "Legacy Custom Holding", revision: 1 },
      ],
      fields: {
        "B.ctrl.name|c1": { value: "e2", state: "ANSWERED", rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" },
        "B.ctrl.kind|c1": { value: "JOINT", state: "ANSWERED", rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" },
      },
    });

  it("shows a compact controller record with a Select control and roles", () => {
    const html = render("B1", page()).replace(/<!-- -->/g, "");
    expect(html).toContain("Controller 1");
    expect(html).toContain(">Select<");
    expect(html).toContain("Roles and responsibilities");
    expect(html).toContain("+ Add Controller");
    expect(html).not.toContain("+ Add a new Controller");
    expect(html).toContain("Harbour Insurance");
    expect(html).toContain("Harbour Asset Management");
    expect(html).toContain("Harbour Bank");
    expect(html).toContain("Not sure – I need help");
  });
  it("keeps saved custom controller names readable and selected", () => {
    const html = render("B1", page());
    expect(html).toContain("Legacy Custom Holding");
    expect(html).toMatch(/<option[^>]*value="e2"[^>]*selected|<option[^>]*selected[^>]*value="e2"/);
  });
  it("removes the type radios, the no-joint checkbox, top-level guidance and status controls", () => {
    const html = render("B1", page());
    expect(html).not.toContain("There are no joint controllers");
    expect(html).not.toContain("Joint controller");
    expect(html).not.toContain("Answer options");
    expect(html).not.toContain("Complete later");
    expect(html).not.toContain("About this section");
  });
  it("shows the controller guidance once, collapsed, near the Controller heading", () => {
    const two = page();
    two.records.push({ id: "c2", collection: "B.ctrl", parentId: null, ordering: 1, revision: 1 });
    const html = render("B1", two).replace(/<!-- -->/g, "");
    expect((html.match(/>Guidance</g) ?? []).length).toBe(1); // once, not per record
    const m = /<details([^>]*)><summary[^>]*>Guidance<\/summary><p[^>]*>([^<]*)<\/p>/.exec(html);
    expect(m).not.toBeNull();
    expect(m![1]).not.toContain("open"); // collapsed by default
    expect(m![2]).toContain("decides why and how personal data is processed");
    expect(m![2]).toContain("jointly decide");
    expect(m![2]).toContain("respective roles and responsibilities");
    expect(html.indexOf("Guidance")).toBeLessThan(html.indexOf("Controller 1"));
  });
  it("puts the single help request after all controller records and the add control", () => {
    const html = render("B1", page()).replace(/<!-- -->/g, "");
    const help = html.indexOf("Not sure – I need help");
    expect(help).toBeGreaterThan(html.indexOf("+ Add Controller"));
    expect(help).toBeGreaterThan(html.indexOf("Roles and responsibilities"));
    expect(help).toBeLessThan(html.indexOf("Save draft"));
    expect(html.match(/Not sure – I need help/g)).toHaveLength(1);
  });
  it("keeps an existing help request, its status and comment", () => {
    const p = page();
    p.fields["B1.help|"] = { value: true, state: "ANSWERED", rationale: "Which entity is joint?", revision: 3, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" };
    const html = render("B1", p);
    expect(html).toContain("Help requested — unresolved");
    expect(html).toContain("Which entity is joint?");
  });
});

describe("2.2 Processors", () => {
  const page = () =>
    pageStub({
      records: [
        { id: "p1", collection: "B.proc", parentId: null, ordering: 0, revision: 1 },
        { id: "s1", collection: "B.sub", parentId: "p1", ordering: 0, revision: 1 },
      ],
    });

  it("keeps the checkbox, drops the instruction sentence, suggestions and Add buttons", () => {
    const html = render("B2", page());
    expect(html).toContain("No processors are involved");
    expect(html).not.toContain("Tick this if no processor");
    expect(html).not.toContain("Suggestions");
    expect(html).not.toMatch(/Add “/);
    expect(html).not.toContain("Answer options");
    expect(html).not.toContain("Complete later");
  });
  it("presents a grouped record in order with the sub-processor nested under its processor", () => {
    const html = render("B2", page()).replace(/<!-- -->/g, "");
    const i = (t: string) => html.indexOf(t);
    expect(i("Processor name")).toBeGreaterThan(-1);
    expect(i("Processor name")).toBeLessThan(i("Roles and responsibilities"));
    expect(i("Roles and responsibilities")).toBeLessThan(i("Data processing agreement (DPA) reference"));
    expect(i("Data processing agreement (DPA) reference")).toBeLessThan(i("Sub-processor 1"));
    expect(html).toContain("+ Add Processor");
    expect(html).toContain("+ Add Sub-processor");
    expect(html).not.toContain("+ Add processor");
    expect(html).not.toContain("+ Add sub-processor");
    expect(html).toContain("Processor 1");
    expect(html).toContain("Sub-processor 1");
  });
  it("has no 'About this section' button; its text is a collapsed Guidance under the heading, above the checkbox", () => {
    const html = render("B2", page()).replace(/<!-- -->/g, "");
    expect(html).not.toContain("About this section");
    const m = /<details([^>]*)><summary[^>]*>Guidance<\/summary><div[^>]*>([\s\S]*?)<\/div><\/details>/.exec(html);
    expect(m).not.toBeNull();
    expect(m![1]).not.toContain("open"); // collapsed by default
    expect(m![2]).toContain("Who processes personal data on the controller’s behalf.");
    expect(m![2]).toContain("A processor processes personal data on behalf of a controller.");
    expect(m![2]).toContain("Example (guidance, not your answer):");
    const i = (t: string) => html.indexOf(t);
    expect(i(">Guidance<")).toBeGreaterThan(i("2.2 Processors and sub-processors"));
    expect(i(">Guidance<")).toBeLessThan(i("No processors are involved")); // the checkbox stays directly below Guidance
  });
  it("puts the 'Not sure - I need help' panel at the bottom, after the entries and their add controls", () => {
    const html = render("B2", page()).replace(/<!-- -->/g, "");
    const help = html.indexOf("Not sure – I need help");
    expect(html.match(/Not sure – I need help/g)).toHaveLength(1);
    expect(help).toBeGreaterThan(html.indexOf("+ Add Sub-processor"));
    expect(help).toBeGreaterThan(html.indexOf("+ Add Processor"));
    expect(help).toBeLessThan(html.indexOf("Save draft"));
    expect(html.indexOf("No processors are involved")).toBeLessThan(html.indexOf("Processor 1")); // checkbox position unchanged
  });
  it("offers 'Choose an existing entity' as a dropdown with the group entities and existing entries, and keeps adding a new entity", () => {
    const p = pageStub({
      records: [{ id: "p1", collection: "B.proc", parentId: null, ordering: 0, revision: 1 }],
      entities: [{ id: "e1", kind: "PARTY", name: "Acme Hosting", revision: 1 }],
    });
    const html = render("B2", p).replace(/<!-- -->/g, "");
    expect(html).not.toContain("Choose an existing entry");
    expect(html).toMatch(/<label[^>]*>Choose an existing entity<\/label><select/);
    const select = /<select[^>]*>([\s\S]*?)<\/select>/.exec(html.slice(html.indexOf("Choose an existing entity")))![1];
    expect(select).toContain("Select…");
    expect(select).toContain("Harbour Insurance");
    expect(select).toContain("Harbour Asset Management");
    expect(select).toContain("Harbour Bank");
    expect(select).toContain("Acme Hosting"); // an existing entity of this assessment
    expect(html).toContain("Add a new entity");
    expect(html).toContain("Rename or delete shared entries");
  });
  it("keeps a saved processor selection and the sub-processor under its processor", () => {
    const p = pageStub({
      records: [
        { id: "p1", collection: "B.proc", parentId: null, ordering: 0, revision: 1 },
        { id: "s1", collection: "B.sub", parentId: "p1", ordering: 0, revision: 1 },
      ],
      entities: [
        { id: "e1", kind: "PARTY", name: "Acme Hosting", revision: 1 },
        { id: "e2", kind: "PARTY", name: "Harbour Insurance", revision: 1 },
      ],
      fields: {
        "B.proc.name|p1": { value: "e2", state: "ANSWERED", rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" },
        "B.sub.name|s1": { value: "e1", state: "ANSWERED", rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" },
      },
    });
    const html = render("B2", p).replace(/<!-- -->/g, "");
    expect(html).toContain("Processor 1 — Harbour Insurance");
    expect(html).toContain("Sub-processor 1 — Acme Hosting");
    expect(html.indexOf("Processor 1 — Harbour Insurance")).toBeLessThan(html.indexOf("Sub-processor 1 — Acme Hosting"));
    expect(html).toContain('aria-label="Selected entries"'); // the saved selections are shown
  });
  it("the dropdown is not offered to someone who cannot edit (read-only)", () => {
    const p = pageStub({ actor: { id: "d1", roles: ["DPO"] }, records: [{ id: "p1", collection: "B.proc", parentId: null, ordering: 0, revision: 1 }] });
    const html = render("B2", p);
    expect(html).not.toContain("Choose an existing entity");
    expect(html).not.toContain("+ Add Processor");
  });
  it("a help request shows as active but opening the control alone changes nothing", () => {
    const withHelp = pageStub({
      fields: { "B2.help|": { value: true, state: "ANSWERED", rationale: "Unsure about hosting", revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" } },
    });
    const html = render("B2", withHelp);
    expect(html).toContain("Help requested — unresolved");
    expect(html).toContain("Unsure about hosting");
    expect(html).toContain("Clear help request");
    expect(render("B2", pageStub())).not.toContain("Help requested");
  });
  it("keeps an existing unresolved state visible with an explicit way to mark it answered", () => {
    const p = pageStub({
      records: [{ id: "p1", collection: "B.proc", parentId: null, ordering: 0, revision: 1 }],
      fields: { "B.proc.role|p1": { value: "Hosts data", state: "NOT_SURE", rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" } },
    });
    const html = render("B2", p).replace(/<!-- -->/g, "");
    expect(html).toContain("Not sure — I need help — unresolved, not “No”");
    expect(html).toContain("Mark as answered");
  });
});

describe("Stage 3: screening suggestions and outcomes", () => {
  const f = (value: unknown, state = "ANSWERED") => ({ value, state: state as "ANSWERED", rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" });

  it("shows an explainable suggestion that is not applied until the user confirms it", () => {
    const page = pageStub({ fields: { "C.inputs.specialCount|": f({ min: 9000, max: 9000 }) } });
    const html = render("C1", page).replace(/<!-- -->/g, "");
    expect(html).toContain("Suggested answer:");
    expect(html).toContain("9,000 individuals with special category or criminal data");
    expect(html).toContain("Use this suggestion: Yes");
    expect(html).not.toContain("You have confirmed this suggestion");
  });

  it("shows the per-sub-question result table for question 5", () => {
    const html = render("C5", pageStub()).replace(/<!-- -->/g, "");
    expect(html).toContain("Question 5 – result for each sub-question");
    expect(html).toContain("5.6 Real-time tracking of location or movement");
    expect(html).toContain("Question 5 is not answered separately");
    expect(html).toContain("Individuals (3.1 total)");
  });

  it("3.6 does not show the Q5 question, its Rationale or Suggested answer, nor a count box under any sub-question", () => {
    const html = render("C5", pageStub()).replace(/<!-- -->/g, "");
    // the wording is kept as plain introductory text, without answer controls
    expect(html).toContain("Q5. Will the processing involve the personal data of 10 000 or more individuals");
    expect(html).not.toContain("Rationale for question 5");
    expect(html).not.toContain("Suggested answer");
    expect(html).not.toContain("Approximately how many");
    expect(html).toContain("5.1 Processing may lead to exposure to financial data");
    expect(html).toContain("5.6");
  });

  it("shows 'Full DPIA indicated — awaiting DPO review' and the independent TIA indication", () => {
    const page = pageStub({ fields: { "C.q1|": f("YES"), "C.q7|": f("YES"), "C.q2|": f(undefined, "NOT_SURE") } });
    const html = render("C8", page).replace(/<!-- -->/g, "");
    expect(html).toContain("Full DPIA indicated — awaiting DPO review");
    expect(html).toContain("TIA follow-up indicated");
    expect(html).toContain("Unresolved screening questions");
    expect(html).toContain("marked “Not sure – I need help”");
  });

  it("question 7 alone indicates a TIA but not a full DPIA", () => {
    const html = render("C8", pageStub({ fields: { "C.q7|": f("YES") } })).replace(/<!-- -->/g, "");
    expect(html).toContain("TIA follow-up indicated");
    expect(html).not.toContain("Full DPIA indicated");
    expect(html).toContain("No confirmed indication yet");
  });

  it("explains the Q6 ambiguity for the DPO", () => {
    const page = pageStub({ fields: { "C.inputs.population|": f({ min: 60000, max: 60000 }), "C.q1|": f("YES") } });
    const html = render("C6", page).replace(/<!-- -->/g, "");
    expect(html).toContain("For DPO review");
    expect(html).toContain("different people or different data");
  });
});

describe("Stage 3: risk register", () => {
  const f = (value: unknown) => ({ value, state: "ANSWERED" as const, rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" });
  const page = () =>
    pageStub({
      records: [
        { id: "k1", collection: "J.risk", parentId: null, ordering: 0, revision: 1 },
        { id: "m1", collection: "J.risk.measure", parentId: "k1", ordering: 0, revision: 1 },
      ],
      fields: {
        "J.risk.name|k1": f("Unauthorised access"),
        "J.risk.inh.p|k1": f("3"), "J.risk.inh.i|k1": f("4"),
        "J.risk.res.p|k1": f("3"), "J.risk.res.i|k1": f("3"),
        "J.risk.due|m1": f("2020-01-01"), "J.risk.status|m1": f("IN_PROGRESS"),
      },
    });

  it("shows a readable register, labelled matrix, calculated scores and Not assessed", () => {
    const html = render("J2", page()).replace(/<!-- -->/g, "");
    expect(html).toContain("Risk register");
    expect(html).toContain("R1");
    expect(html).toContain("Unauthorised access");
    expect(html).toContain("12");
    expect(html).toContain("Not set"); // optional target
    expect(html).toContain("matrix (impact × probability)");
    expect(html).toContain("Probability 4");
    expect(html).toContain("Impact 4");
  });
  it("flags HIGH current residual risk with the consultation prompt and shows overdue measures", () => {
    const html = render("J2", page()).replace(/<!-- -->/g, "");
    expect(html).toContain("Current residual risk is HIGH");
    expect(html).toContain("Overdue");
    expect(html).toContain("do not change any score or decision");
  });
  it("offers example risks as starting points that must be adapted and confirmed", () => {
    const html = render("J2", pageStub());
    expect(html).toContain("Start from an example risk");
    expect(html).toContain("You must adapt it to your processing");
    expect(html).toContain("without scores");
  });
  it("shows the consultation prompt in the supervisory authority section only for current residual HIGH", () => {
    expect(render("K3", page()).replace(/<!-- -->/g, "")).toContain("For the DPO and owner to consider");
    expect(render("K3", pageStub())).toContain("A high inherent score alone does not trigger this question");
  });
});

describe("3.3 Screening question 2: only the main question remains", () => {
  const f = (value: unknown) => ({ value, state: "ANSWERED" as const, rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" });
  const countOf = (html: string, text: string) => (html.match(new RegExp(`>${text}<`, "g")) ?? []).length;

  it("does not show Part 1, Part 2 or Part 3, and keeps the main question with Yes/No, one 'Answer options' and the Rationale", () => {
    const html = render("C2", pageStub()).replace(/<!-- -->/g, "");
    expect(html).not.toContain("Part 1");
    expect(html).not.toContain("Part 2");
    expect(html).not.toContain("Part 3");
    expect(html).not.toContain("Is the evaluation or scoring systematic and extensive?");
    expect(html).toContain("Will you conduct systematic and extensive evaluations or scoring");
    expect(html).toContain(">Yes<");
    expect(html).toContain(">No<");
    expect(countOf(html, "Answer options")).toBe(1); // under the main question only
    expect(html).toContain(">Rationale<");
    expect(html.indexOf("Answer options")).toBeLessThan(html.indexOf(">Rationale<")); // none after the Rationale
    expect(html.slice(html.indexOf(">Rationale<"))).not.toContain("Answer options");
  });
  it("the explanation no longer refers to helper questions that are not shown", () => {
    expect(render("C2", pageStub())).not.toContain("helper questions");
  });
  it("saved part answers are kept and still feed the suggestion, even though the parts are not shown", () => {
    const p = pageStub({ fields: { "C.q2.systematic|": f("YES"), "C.q2.automated|": f("YES"), "C.q2.significant|": f("YES") } });
    const html = render("C2", p).replace(/<!-- -->/g, "");
    expect(html).not.toContain("Part 1");
    expect(html).toContain("Suggested answer");
    expect(html).toContain("Yes"); // the three saved parts all apply
  });
  it("the part fields still exist in the content (stored, exported, in snapshots), only hidden in the form", () => {
    for (const id of ["C.q2.systematic", "C.q2.automated", "C.q2.significant"]) {
      const def = fieldIndex.get(id)!.def;
      expect(def.hideInForm, id).toBe(true);
      expect(def.hidden, id).toBeFalsy();
    }
    expect(fieldIndex.get("C.q2.rationale")!.def.noAnswerOptions).toBe(true);
  });
  it("3.2 Screening question 1 keeps one 'Answer options' under the main question and none under the Rationale", () => {
    const html = render("C1", pageStub()).replace(/<!-- -->/g, "");
    expect(countOf(html, "Answer options")).toBe(1);
    expect(html).toContain(">Rationale<");
    expect(html.indexOf("Answer options")).toBeLessThan(html.indexOf(">Rationale<"));
    expect(html.slice(html.indexOf(">Rationale<"))).not.toContain("Answer options");
    expect(html).toContain(">Yes<");
    expect(html).not.toContain("Worked out with the template"); // the rules footnote is not shown on 3.2
  });
  it("every screening question page (3.2 to 3.8) has no 'Answer options' under any Rationale", () => {
    for (const sub of ["C1", "C2", "C3", "C4", "C5", "C6", "C7"]) {
      const html = render(sub, pageStub()).replace(/<!-- -->/g, "");
      let from = 0;
      let boxes = 0;
      while (true) {
        const at = html.indexOf(">Rationale", from);
        if (at < 0) break;
        boxes++;
        // from this Rationale label up to the next question label or the end of the form, no 'Answer options' control may appear
        const next = html.indexOf(">Rationale", at + 1);
        const slice = html.slice(at, next < 0 ? undefined : next);
        const beforeNextQuestion = slice.split(/<legend|<label class="font-semibold|<h3/)[0];
        expect(beforeNextQuestion, `${sub} rationale ${boxes}`).not.toContain("Answer options");
        from = at + 1;
      }
      expect(boxes, sub).toBeGreaterThan(0);
    }
  });
  it("every screening-question Rationale field is defined without an Answer options control", () => {
    const ids = [...fieldIndex.keys()].filter((id) => /^C\.q[1-7](\.s[1-6])?\.rationale$/.test(id));
    expect(ids.length).toBe(13); // q1 to q7 plus the six Q5 sub-questions
    for (const id of ids) expect(fieldIndex.get(id)!.def.noAnswerOptions, id).toBe(true);
  });
  it("the main questions keep their 'Answer options' control (3.4 and 3.7 have exactly one)", () => {
    expect(countOf(render("C3", pageStub()).replace(/<!-- -->/g, ""), "Answer options")).toBe(1);
    expect(countOf(render("C6", pageStub()).replace(/<!-- -->/g, ""), "Answer options")).toBe(1);
  });
  it("the Rationale fields themselves remain, as do the Yes/No answers", () => {
    for (const sub of ["C3", "C4", "C5", "C6", "C7"]) {
      const html = render(sub, pageStub()).replace(/<!-- -->/g, "");
      expect(html, sub).toContain(">Rationale");
      expect(html, sub).toContain(">Yes<");
    }
  });
  it("the suggestion box on 3.3 no longer lists the part answers or the rules footnote, while other questions keep them", () => {
    const c2 = render("C2", pageStub()).replace(/<!-- -->/g, "");
    expect(c2).toContain("Suggested answer");
    expect(c2).toContain("All three parts must apply");
    expect(c2).not.toContain("Your part answers");
    expect(c2).not.toContain("Worked out with the template");
    expect(c2).not.toContain("rules-1.0.0");
    const c1 = render("C1", pageStub()).replace(/<!-- -->/g, "");
    expect(c1).not.toContain("Worked out with the template");
    const c4 = render("C4", pageStub()).replace(/<!-- -->/g, "");
    expect(c4).not.toContain("Part 1");
    expect(c4).not.toContain("Part 2");
    expect(c4).not.toContain("Your part answers");
    expect(c4).not.toContain("Use this suggestion");
    expect(c4).not.toContain("Worked out with the template");
    expect(c4).toContain("Suggested answer");
    expect(countOf(c4, "Answer options")).toBe(1);
  });
});

describe("3.1 Screening inputs", () => {
  const html = () => render("C0", pageStub()).replace(/<!-- -->/g, "");

  it("has no 'Answer options' section anywhere on the page, and keeps the three inputs", () => {
    const h = html();
    expect(h).not.toContain("Answer options");
    expect(h).toContain("Scope and time period these counts refer to");
    expect(h).toContain("Approximately how many individuals does the processing involve in total?");
    expect(h).toContain("Approximately how many individuals have special category");
    expect((h.match(/I can only give a range/g) ?? []).length).toBe(2); // the range option stays
  });
  it("the guidance of the two counts no longer says to mark 'Not sure', but keeps the rest", () => {
    const h = html();
    expect(h).not.toContain("genuinely do not know");
    expect(h).not.toContain("Not sure — I need help");
    expect((h.match(/Give your best estimate\. A range is fine\./g) ?? []).length).toBe(2);
  });
  it("other screening pages keep their 'Answer options' and the original count guidance (3.2 and 3.6)", () => {
    expect(render("C1", pageStub())).toContain("Answer options");
    expect(render("C5", pageStub())).toContain("Answer options");
  });
  it("an existing unresolved state on a count stays visible even though the options control is gone", () => {
    const p = pageStub({ fields: { "C.inputs.population|": { value: null, state: "NOT_SURE", rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" } } });
    const h = render("C0", p).replace(/<!-- -->/g, "");
    expect(h).toContain("Not sure — I need help — unresolved, not “No”");
  });
});

describe("4.1 Scope of this DPIA", () => {
  it("shows no 'Answer options' and no 'Guidance' but keeps the three questions", () => {
    const html = render("D1", pageStub()).replace(/<!-- -->/g, "");
    expect(html).toContain("What is included in this assessment?");
    expect(html).toContain("If any part of the processing is covered by a separate DPIA, reference it here");
    expect(html).toContain("Explain what has been excluded and why");
    expect(html).not.toContain("Answer options");
    expect(html).not.toContain(">Guidance<");
  });
});

describe("4.2 Estimated launch date", () => {
  it("shows the date question without 'Answer options'", () => {
    const html = render("D2", pageStub()).replace(/<!-- -->/g, "");
    expect(html).toContain("Estimated launch date of the processing");
    expect(html).not.toContain("Answer options");
  });
});

describe("5.1 Purposes, data and lawful basis", () => {
  it("shows exactly one 'Answer options' per purpose, after the Lawful basis field", () => {
    const html = render("E1", pageWithRecords()).replace(/<!-- -->/g, "");
    const records = (html.match(/Lawful basis — Article 6\(1\) GDPR/g) ?? []).length;
    expect(records).toBeGreaterThan(0);
    expect((html.match(/Answer options/g) ?? []).length).toBe(records);
    const at = html.indexOf("Answer options");
    expect(html.indexOf("Lawful basis — Article 6(1) GDPR")).toBeLessThan(at);
    expect(html.indexOf("Justification")).toBeGreaterThan(at);
  });
});

describe("5.2 Special category and criminal offence data", () => {
  it("keeps only the 'Answer options' under the Yes/No question", () => {
    const html = render("E2", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).toContain("Does the processing involve special category personal data");
    expect((html.match(/Answer options for /g) ?? []).length).toBe(1); // one control, under the Yes/No question
    const at = html.indexOf("Answer options");
    if (at >= 0) expect(html.indexOf("Special categories of personal data")).toBeGreaterThan(at);
  });
});

describe("5.3 Further use of personal data", () => {
  it("has no 'Answer options' under the Explain box", () => {
    const html = render("E3", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).toContain("Explain whether the personal data will be used");
    const at = html.indexOf("Explain whether the personal data will be used");
    expect(html.slice(at, at + 1500)).not.toContain("Answer options for Explain whether");
    expect(html).toContain("Answer options for Will personal data be used");
  });
});

describe("5.4 Nature of the processing", () => {
  it("has no 'Answer options' anywhere and no Guidance under the data flow reference", () => {
    const html = render("E4", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).not.toContain("Answer options");
    const at = html.indexOf("Reference to an existing data flow diagram");
    expect(at).toBeGreaterThan(0);
    expect(html.slice(at, at + 600)).not.toContain(">Guidance<");
    expect(html).toContain("How and from whom is the data collected?");
  });
});

describe("5.5 and 5.6 have no 'Answer options'", () => {
  it("shows the questions without any 'Answer options' control", () => {
    for (const [sub, q] of [["E5", "Approximately how many individuals are affected?"], ["E6", "What is your relationship with the individuals"]]) {
      const html = render(sub, pageWithRecords()).replace(/<!-- -->/g, "");
      expect(html, sub).toContain(q);
      expect(html, sub).not.toContain("Answer options");
    }
  });
});

describe("5.5 Scope of the processing: no overall summary box", () => {
  it("shows only the heading 'Scope of the processing' with its Guidance (no overall-summary wording, no text box), and keeps the four questions", () => {
    const html = render("E5", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).not.toContain("overall summary");
    expect(html).not.toContain("(optional)");
    expect(html).not.toContain(">Scope of the processing<"); // the section title already says it
    expect(html).toContain(">Guidance<");
    expect(html.match(/<textarea/g)?.length).toBe(4);
    expect(html).toContain("Approximately how many individuals are affected?");
    expect(html).toContain("Which countries or regions does the processing cover?");
  });
});

describe("5.4 Nature of the processing: heading and Guidance without a text box", () => {
  it("shows 'Nature of the processing' with its Guidance but no overall-summary wording or box", () => {
    const html = render("E4", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).not.toContain("overall summary");
    expect(html).not.toContain(">Nature of the processing<"); // the section title already says it
    expect(html).toContain(">Guidance<");
    expect(html.match(/<textarea/g)?.length).toBe(4); // the four questions only
  });
});

describe("5.6 Context of the processing: heading and Guidance without a text box", () => {
  it("shows 'Context of the processing' with its Guidance but no overall-summary wording or box", () => {
    const html = render("E6", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).not.toContain("overall summary");
    expect(html).not.toContain(">Context of the processing<"); // the section title already says it
    expect(html).toContain(">Guidance<");
    expect(html.match(/<textarea/g)?.length).toBe(4);
  });
});

describe("5.7 Data sharing: recipients have no 'Answer options'", () => {
  it("shows the recipient fields without any 'Answer options' control", () => {
    const html = render("E7", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).toContain("Recipient name");
    expect(html).toContain("Transfer method");
    // only the "No data is shared" checkbox keeps its control; nothing inside the recipients does
    expect(html.slice(html.indexOf("Recipients"))).not.toContain("Answer options");
    expect(html).toContain("Answer options for No data is shared");
  });
});

describe("6.2 AI system description", () => {
  it("shows the five questions without 'Answer options'", () => {
    const html = render("F2", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).toContain("AI type");
    expect(html).toContain("Data outputs");
    expect(html).not.toContain("Answer options");
  });
});

describe("7.1 Internal policies", () => {
  it("shows the questions without any 'Answer options'", () => {
    const p = pageStub({ fields: { "G.internal.status|": { value: "NO", state: "ANSWERED", rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" } } });
    const html = render("G1", p).replace(/<!-- -->/g, "");
    expect(html).toContain("Does the processing comply with the relevant internal policies");
    expect(html).toContain("What is missing?");
    expect(html).not.toContain("Answer options");
  });
});

describe("7.2 External requirements", () => {
  it("shows the question and the requirement fields without any 'Answer options'", () => {
    const html = render("G2", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).toContain("Does the processing need to comply with any external regulations");
    expect(html).not.toContain("Answer options");
  });
});

describe("8.1 Data minimisation, retention and deletion", () => {
  it("shows the three questions with their Guidance but no 'Answer options'", () => {
    const html = render("H1", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).toContain("Why is this data necessary?");
    expect(html).toContain("Deletion or disposal method");
    expect(html).toContain(">Guidance<");
    expect(html).not.toContain("Answer options");
  });
});

describe("8.2 Data quality", () => {
  it("shows the three questions without 'Answer options'", () => {
    const html = render("H2", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).toContain("How is quality ensured?");
    expect(html).not.toContain("Answer options");
  });
});

describe("8.3 Data security", () => {
  it("shows the questions without 'Answer options'", () => {
    const yes = (v: string) => ({ value: v, state: "ANSWERED" as const, rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" });
    const p = pageStub({ fields: { "H.sec.dr|": yes("YES"), "H.sec.audit|": yes("YES") } });
    const html = render("H3", p).replace(/<!-- -->/g, "");
    expect(html).toContain("Security measures");
    expect(html).toContain("Audit logging");
    expect(html).toContain("What is logged");
    expect(html).not.toContain("Answer options");
  });
});

describe("8.4 and 8.5 have no 'Answer options' except where 'Not applicable' is chosen", () => {
  it("8.4 (Article 5 principles) has none", () => {
    const html = render("H4", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).toContain("Implementation status");
    expect(html).not.toContain("Answer options");
  });
  it("8.4 shows each principle as: heading, Guidance, Implementation status, then the free-text box", () => {
    const html = render("H4", pageWithRecords()).replace(/<!-- -->/g, "");
    const heading = html.indexOf(">Fairness — processing must not disadvantage or mislead data subjects<");
    const guidance = html.indexOf(">Guidance<", heading);
    const status = html.indexOf("Implementation status", heading);
    const box = html.indexOf("<textarea", heading);
    expect(heading).toBeGreaterThan(-1);
    expect(heading).toBeLessThan(guidance);
    expect(guidance).toBeLessThan(status);
    expect(status).toBeLessThan(box);
    // the heading is not repeated as a visible label above the text box
    expect(html).toContain('class="sr-only">Fairness — processing must not disadvantage or mislead data subjects');
  });
  it("8.5 shows each right as: heading, Guidance, Implementation status, then the free-text box", () => {
    const html = render("H5", pageWithRecords()).replace(/<!-- -->/g, "");
    const heading = html.indexOf(">Right to be informed<");
    const guidance = html.indexOf(">Guidance<", heading);
    const status = html.indexOf("Implementation status", heading);
    const box = html.indexOf("<textarea", heading);
    expect(heading).toBeGreaterThan(-1);
    expect(heading).toBeLessThan(guidance);
    expect(guidance).toBeLessThan(status);
    expect(status).toBeLessThan(box);
  });
  const answered = (v: unknown) => ({ value: v, state: "ANSWERED" as const, rationale: null, revision: 1, editorName: "A", lastEditedAt: "2026-11-07T10:00:00.000Z" });
  it("8.5: the two conditional rights are always shown, with 'Not applicable' as a fourth option and no 'Answer options'", () => {
    const html = render("H5", pageWithRecords()).replace(/<!-- -->/g, "");
    expect(html).toContain(">Right not to be subject to automated decision-making<");
    expect(html).toContain(">Right to withdraw consent<");
    expect((html.match(/Not applicable/g) ?? []).length).toBe(2);
    expect(html).not.toContain("Answer options");
  });
});

describe("3.9 Screening outcome: the owner can send the pre-assessment to the DPO", () => {
  const withStatus = (screeningStatus: string, actor: PageData["actor"]) => {
    const base = pageStub();
    return { ...base, actor, ctx: { ...base.ctx, screeningStatus: screeningStatus as never }, assessment: { ...base.assessment, screeningStatus } };
  };
  it("shows the owner the submit step before the screening is submitted, and says the DPO has not decided yet", () => {
    const html = render("C8", withStatus("NOT_SUBMITTED", { id: "o1", roles: ["OWNER"] })).replace(/<!-- -->/g, "");
    expect(html).toContain("Checking whether the pre-assessment can be submitted");
    expect(html).not.toContain("Recording the DPO’s screening decision arrives in a later stage");
    expect(html).toContain("The DPO records the screening decision after you submit");
  });
  it("tells the owner it is with the DPO once submitted", () => {
    const html = render("C8", withStatus("AWAITING_DPO", { id: "o1", roles: ["OWNER"] })).replace(/<!-- -->/g, "");
    expect(html).toContain("Submitted — awaiting the DPO’s screening decision");
  });
  it("shows the DPO neither", () => {
    const html = render("C8", withStatus("NOT_SUBMITTED", { id: "d1", roles: ["DPO"] })).replace(/<!-- -->/g, "");
    expect(html).not.toContain("Checking whether the pre-assessment can be submitted");
    expect(html).not.toContain("Submitted — awaiting");
  });
});

describe("DPO: from the screening outcome straight to the screening decision", () => {
  const awaiting = (actor: PageData["actor"]) => {
    const base = pageStub({ actor });
    return { ...base, ctx: { ...base.ctx, screeningStatus: "AWAITING_DPO" as const }, assessment: { ...base.assessment, screeningStatus: "AWAITING_DPO" } };
  };
  it("sends the assigned DPO's 'Next' on 3.9 to the screening decision form (Gate 1)", () => {
    const html = render("C8", awaiting({ id: "d1", roles: ["DPO"] })).replace(/<!-- -->/g, "");
    expect(html).toContain('href="/assessments/a1/review#screening-gate"');
    expect(html).toContain("Next: DPO screening decision");
  });
  it("keeps the normal 'Next' for the owner", () => {
    const html = render("C8", awaiting({ id: "o1", roles: ["OWNER"] })).replace(/<!-- -->/g, "");
    expect(html).toContain('href="/assessments/a1/s/C9"');
    expect(html).not.toContain("#screening-gate");
  });
  it("3.10 shows no explanatory read-only box", () => {
    const html = render("C9", awaiting({ id: "d1", roles: ["DPO"] })).replace(/<!-- -->/g, "");
    expect(html).not.toContain("This section only shows the DPO screening decision");
    expect(html).not.toContain("You can read this section but not edit it");
  });
});
