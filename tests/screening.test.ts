import { describe, expect, it } from "vitest";
import { buildModel, type RecordRow, type RespRow } from "@/domain/model";
import {
  SCREENING_RULES,
  evaluateScreening,
  thresholdTri,
  toQty,
  type QId,
} from "@/domain/screening";

const r = (fieldId: string, value: unknown, state: RespRow["state"] = "ANSWERED", recordId = "", rationale?: string): RespRow => ({
  fieldId, recordId, value, state, rationale,
});
const q = (min: number, max = min) => ({ min, max });
const ev = (rows: RespRow[], recs: RecordRow[] = []) => evaluateScreening(buildModel(rows, recs).ctx);
const sub = (e: ReturnType<typeof ev>, key: string) => e.q5.find((s) => s.key === key)!;

describe("screening rules are versioned template data (not statutory thresholds)", () => {
  it("exposes inclusive thresholds and a rules version", () => {
    expect(SCREENING_RULES.version).toBe("rules-1.0.0");
    expect(SCREENING_RULES.thresholds).toEqual({ q1: 5000, q5: 10000, q6: 50000 });
  });
  it("is inclusive at the threshold and unresolved when an estimate straddles it", () => {
    expect(thresholdTri(q(5000), 5000)).toBe("YES");
    expect(thresholdTri(q(4999), 5000)).toBe("NO");
    expect(thresholdTri(q(4000, 6000), 5000)).toBe("UNRESOLVED");
    expect(thresholdTri(q(5000, 8000), 5000)).toBe("YES");
    expect(thresholdTri(q(100, 4999), 5000)).toBe("NO");
    expect(thresholdTri(null, 5000)).toBe("UNRESOLVED");
  });
  it("rejects malformed quantities", () => {
    expect(toQty({ min: 5, max: 3 })).toBeNull();
    expect(toQty({ min: -1, max: 3 })).toBeNull();
    expect(toQty("12")).toBeNull();
    expect(toQty({ min: 3, max: 3 })).toEqual({ min: 3, max: 3 });
  });
});

describe("question 1", () => {
  it("suggests from the special-category / criminal count and never double counts (one distinct count)", () => {
    expect(ev([r("C.inputs.specialCount", q(5000))]).questions.q1.suggestion).toBe("YES");
    expect(ev([r("C.inputs.specialCount", q(4999))]).questions.q1.suggestion).toBe("NO");
    expect(ev([r("C.inputs.specialCount", q(2000, 9000))]).questions.q1.suggestion).toBe("UNRESOLVED");
    expect(ev([]).questions.q1.suggestion).toBe("UNRESOLVED");
  });
  it("suggests No when section 4.2 says no such data is involved", () => {
    expect(ev([r("E.sc.applies", "NO")]).questions.q1.suggestion).toBe("NO");
  });
});

describe("question 5 – introduction; sub-questions use the 3.1 total", () => {
  const pop = (v: number) => r("C.inputs.population", q(v));
  it("a sub-question is Yes only when the risk applies AND the 3.1 total is 10 000 or more (inclusive)", () => {
    const yes = ev([pop(10000), r("C.q5.s2", "YES")]);
    expect(sub(yes, "s2").result).toBe("YES");
    expect(yes.questions.q5.suggestion).toBe("YES");
    expect(yes.questions.q5.confirmed).toBe("YES"); // derived, not answered separately
    expect(sub(ev([pop(9999), r("C.q5.s2", "YES")]), "s2").result).toBe("NO");
  });
  it("is No when either condition is definitely not met, even if the other is unknown", () => {
    expect(sub(ev([r("C.q5.s3", "NO")]), "s3").result).toBe("NO"); // total unknown
    expect(sub(ev([pop(500)]), "s3").result).toBe("NO"); // risk unknown
  });
  it("is Unresolved when uncertainty could change the result", () => {
    expect(sub(ev([pop(20000), r("C.q5.s4", "YES", "NOT_SURE")]), "s4").result).toBe("UNRESOLVED");
    expect(sub(ev([r("C.q5.s4", "YES")]), "s4").result).toBe("UNRESOLVED"); // no total in 3.1
    expect(sub(ev([r("C.inputs.population", q(8000, 12000)), r("C.q5.s4", "YES")]), "s4").result).toBe("UNRESOLVED");
  });
  it("ignores any saved per-sub-question count and the saved answer to question 5 itself", () => {
    const e = ev([pop(3000), r("C.q5.s1", "YES"), r("C.q5.s1.count", q(50000)), r("C.q5", "YES")]);
    expect(sub(e, "s1").result).toBe("NO");
    expect(e.questions.q5.confirmed).toBe("NO");
  });
  it("question 5 is Yes while another sub-question is unresolved, and never needs a separate answer or rationale", () => {
    const e = ev([pop(15000), r("C.q5.s1", "YES"), r("C.q5.s5", undefined, "NOT_SURE")]);
    expect(e.questions.q5.confirmed).toBe("YES");
    expect(sub(e, "s5").result).toBe("UNRESOLVED");
    expect(e.questions.q5.override).toBe(false);
    expect(e.questions.q5.overrideNeedsRationale).toBe(false);
  });
  it("checks 5.6 with the same two-condition structure", () => {
    expect(sub(ev([pop(12000), r("C.q5.s6", "YES")]), "s6").result).toBe("YES");
    expect(sub(ev([pop(12000), r("C.q5.s6", "NO")]), "s6").result).toBe("NO");
  });
});

describe("questions 2 and 4 (compound conditions)", () => {
  it("question 2 needs all three parts", () => {
    const parts = (a: string, b: string, c: string) =>
      ev([r("C.q2.systematic", a), r("C.q2.automated", b), r("C.q2.significant", c)]).questions.q2.suggestion;
    expect(parts("YES", "YES", "YES")).toBe("YES");
    expect(parts("YES", "NO", "YES")).toBe("NO");
    expect(parts("YES", "YES", "")).toBe("UNRESOLVED");
  });
  it("question 4 needs systematic AND large-scale", () => {
    const e = (a: string, b: string) => ev([r("C.q4.systematic", a), r("C.q4.largeScale", b)]).questions.q4.suggestion;
    expect(e("YES", "YES")).toBe("YES");
    expect(e("YES", "NO")).toBe("NO");
    expect(e("YES", "")).toBe("UNRESOLVED");
  });
  it("question 3 has no derived suggestion", () => {
    expect(ev([]).questions.q3.noSuggestion).toBe(true);
  });
});

describe("question 6 – provisional handling of 'not already covered'", () => {
  it("flags for DPO review when the population is at least 50 000 and any of Q1-Q5 is confirmed Yes", () => {
    const e = ev([r("C.inputs.population", q(60000)), r("C.q1", "YES")]);
    expect(e.questions.q6.suggestion).toBe("YES");
    expect(e.questions.q6.flags.join(" ")).toContain("Q6_NOT_ALREADY_COVERED");
    expect(e.warnings.join(" ")).toContain("different people or different data");
  });
  it("does not flag when no earlier question is Yes, and never silently treats the ambiguity as No", () => {
    const none = ev([r("C.inputs.population", q(60000)), r("C.q1", "NO")]);
    expect(none.questions.q6.flags).toEqual([]);
    expect(none.questions.q6.suggestion).toBe("YES");
    const flagged = ev([r("C.inputs.population", q(60000)), r("C.q3", "YES")]);
    expect(flagged.questions.q6.suggestion).not.toBe("NO");
  });
  it("is No below the threshold and unresolved for a straddling estimate", () => {
    expect(ev([r("C.inputs.population", q(49999))]).questions.q6.suggestion).toBe("NO");
    expect(ev([r("C.inputs.population", q(40000, 60000))]).questions.q6.suggestion).toBe("UNRESOLVED");
  });
});

describe("question 7 – a place-name hint must never decide the question", () => {
  const recs: RecordRow[] = [{ id: "s1", collection: "E.share", ordering: 0 }, { id: "s2", collection: "E.share", ordering: 1 }];
  const loc = (...ls: string[]) => ev(ls.map((l, i) => r("E.share.location", l, "ANSWERED", `s${i + 1}`)), recs).questions.q7;

  it("suggests Yes only for a recognised place outside the EU/EEA, and never confirms it", () => {
    const q7 = loc("Mumbai, India");
    expect(q7.suggestion).toBe("YES");
    expect(q7.confirmed).toBe("UNRESOLVED");
    expect(loc("Data centre in the United States").suggestion).toBe("YES");
    expect(loc("UK").suggestion).toBe("YES");
  });
  it("leaves unrecognised, ambiguous or EU-sounding locations unresolved, never No and never 'inside the EU/EEA'", () => {
    for (const place of ["Tallinn, Estonia", "Georgia", "Ukraine", "Indiana", "Sweden", "EU data centre", "Cloud provider, unknown region", "Mauritius", "Norway"]) {
      const q7 = loc(place);
      expect(q7.suggestion, place).toBe("UNRESOLVED");
      expect(q7.basis.join(" "), place).toContain("could not be judged automatically");
      expect(q7.basis.join(" "), place).toContain("does not mean they are inside the EU/EEA");
    }
  });
  it("never suggests No by default, even with no recipients, no sharing and no processors recorded", () => {
    expect(ev([]).questions.q7.suggestion).toBe("UNRESOLVED");
    expect(ev([r("E.share.none", true), r("B.proc.none", true)]).questions.q7.suggestion).toBe("UNRESOLVED");
    expect(ev([]).questions.q7.basis.join(" ")).toContain("no suggestion can be made");
  });
  it("one recognised place makes the suggestion Yes even when another location is unrecognised", () => {
    expect(loc("Tallinn", "Singapore").suggestion).toBe("YES");
  });
  it("always reminds that question 7 covers access by support teams, group companies, cloud providers and sub-processors", () => {
    expect(loc("Tallinn").basis.join(" ")).toContain("support teams");
    expect(loc("India").basis.join(" ")).toContain("sub-processors");
  });
  it("leaves the source question intact: the confirmed answer comes only from the user", () => {
    expect(loc("India").confirmed).toBe("UNRESOLVED");
    const confirmedNo = ev([r("E.share.location", "India", "ANSWERED", "s1"), r("C.q7", "NO")], recs).questions.q7;
    expect(confirmedNo.confirmed).toBe("NO");
    expect(confirmedNo.override).toBe(true); // the user may disagree; an explanation is then required
  });
});

describe("independent outcomes", () => {
  const confirm = (m: Partial<Record<QId, string>>): RespRow[] => Object.entries(m).map(([k, v]) => r(`C.${k}`, v));

  it("any confirmed Yes in Q1-Q6 indicates a full DPIA", () => {
    for (const k of ["q1", "q2", "q3", "q4", "q6"] as QId[]) {
      const o = ev(confirm({ [k]: "YES" })).outcomes;
      expect(o.fullDpiaIndicated, k).toBe(true);
      expect(o.fullBecause).toEqual([k]);
    }
  });
  it("question 5 indicates a full DPIA through its sub-questions, not through its own answer", () => {
    const o = ev([r("C.inputs.population", q(10000)), r("C.q5.s1", "YES")]).outcomes;
    expect(o.fullDpiaIndicated).toBe(true);
    expect(o.fullBecause).toEqual(["q5"]);
    expect(ev(confirm({ q5: "YES" })).outcomes.fullDpiaIndicated).toBe(false);
  });
  it("question 7 alone indicates TIA follow-up and never a full DPIA", () => {
    const o = ev(confirm({ q7: "YES" })).outcomes;
    expect(o.tiaIndicated).toBe(true);
    expect(o.fullDpiaIndicated).toBe(false);
  });
  it("both can be indicated independently", () => {
    const o = ev(confirm({ q1: "YES", q7: "YES" })).outcomes;
    expect(o.fullDpiaIndicated && o.tiaIndicated).toBe(true);
  });
  it("lists unresolved questions separately and they never cancel a positive indication", () => {
    const e = ev([r("C.q1", "YES"), r("C.q2", undefined, "NOT_SURE"), r("C.q3", undefined, "COMPLETE_LATER")]);
    expect(e.outcomes.fullDpiaIndicated).toBe(true);
    const un = e.outcomes.unresolved.map((u) => u.q);
    expect(un).toContain("q2");
    expect(un).toContain("q3");
    expect(e.outcomes.unresolved.find((u) => u.q === "q2")!.reason).toContain("Not sure");
  });
  it("'Not sure' is never treated as No, even if a value was left behind", () => {
    const e = ev([r("C.q3", "NO", "NOT_SURE")]);
    expect(e.questions.q3.confirmed).toBe("UNRESOLVED");
    expect(e.outcomes.headline).toBe("NO_CONFIRMED_INDICATION");
  });
  it("only says there is no screening indication when every question is answered and none is Yes", () => {
    const all = Object.fromEntries((["q1", "q2", "q3", "q4", "q6", "q7"] as QId[]).map((k) => [k, "NO"]));
    const subs = ["s1", "s2", "s3", "s4", "s5", "s6"].map((k) => r(`C.q5.${k}`, "NO"));
    expect(ev([...confirm(all), ...subs]).outcomes.headline).toBe("NO_INDICATION");
    expect(ev([]).outcomes.headline).toBe("NO_CONFIRMED_INDICATION");
  });
});

describe("suggestions need confirmation and overrides need an explanation", () => {
  it("does not confirm anything by itself", () => {
    const e = ev([r("C.inputs.specialCount", q(9000))]);
    expect(e.questions.q1.suggestion).toBe("YES");
    expect(e.questions.q1.confirmed).toBe("UNRESOLVED");
    expect(e.outcomes.fullDpiaIndicated).toBe(false);
  });
  it("flags an override without a rationale, and accepts one with a rationale", () => {
    const base = [r("C.inputs.specialCount", q(9000)), r("C.q1", "NO")];
    const without = ev(base).questions.q1;
    expect(without.override).toBe(true);
    expect(without.overrideNeedsRationale).toBe(true);
    const withR = ev([...base, r("C.q1.rationale", "Counted twice", "ANSWERED")]).questions.q1;
    expect(withR.override).toBe(true);
    expect(withR.overrideNeedsRationale).toBe(false);
  });
  it("confirming the suggestion is not an override", () => {
    const q1 = ev([r("C.inputs.specialCount", q(9000)), r("C.q1", "YES")]).questions.q1;
    expect(q1.override).toBe(false);
  });
});
