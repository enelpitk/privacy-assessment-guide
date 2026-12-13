import type { Cond } from "@/domain/conditions";
import type { ChangeClass, WorkflowOwner } from "@/domain/permissions";

export type { ChangeClass, WorkflowOwner };

export type FieldType =
  | "text"
  | "longtext"
  | "date"
  | "number"
  | "quantity"
  | "choice"
  | "multi"
  | "yesno"
  | "flag"
  | "entity"
  | "entities"
  | "person"
  | "link"
  | "computed";

export type EntityKindName = "PARTY" | "DATA_SUBJECT" | "DATA_CATEGORY";

export interface Option {
  value: string;
  label: string;
  description?: string;
  /** Inventory ID this source choice maps to. */
  id?: string;
}

export interface Help {
  /** Keep the inline text visible: it is a qualification or the question itself, needed to answer correctly. */
  essential?: boolean;
  /** One or two plain-English sentences shown under the question. */
  inline?: string;
  /** "Explain this" text. */
  explain?: string;
  /** "What should my answer include?" */
  include?: string;
  /** Illustrative example. Guidance only, never an answer. */
  example?: string;
}

export interface Hint {
  when: Cond;
  text: string;
}

export interface FieldDef {
  kind: "field";
  id: string;
  label: string;
  /** Original template wording when the label is split or adapted. */
  sourceText?: string;
  type: FieldType;
  options?: Option[];
  /** Excluded from completeness when true. */
  optional?: boolean;
  allowNA?: boolean;
  allowNotSure?: boolean; // default true
  help?: Help;
  hints?: Hint[];
  activeWhen?: Cond;
  /** Field counts as complete when this holds even if unanswered. */
  completeWhen?: Cond;
  workflow?: WorkflowOwner;
  workflowNote?: string;
  /** Inventory IDs for guidance / example / rule rows satisfied by this field's help. */
  covers?: string[];
  /** Not in the source inventory (added by the application). */
  added?: boolean;
  entityKind?: EntityKindName;
  /** CD-24: whether a "Yes" answer is a favourable or concern signal. The stored answer is never reversed. */
  yesMeaning?: "favourable" | "concern";
  yesMeaningText?: string;
  changeClass?: ChangeClass; // default SUBSTANTIVE
  computed?: "inherentScore" | "residualScore" | "targetScore" | "owner" | "displayId" | "dpoName";
  maxLength?: number;
  placeholder?: string;
  /** Stored and exported, but not shown in the questionnaire and never counted. */
  hidden?: boolean;
  /** Not shown in the questionnaire form, but still stored, exported, shown in snapshots and used by the screening rules. */
  hideInForm?: boolean;
  /** No "Answer options" control under this field (an existing unresolved state is still shown). */
  noAnswerOptions?: boolean;
  /** No "Guidance" disclosure under this field (the wording stays in the content and exports). */
  noGuidance?: boolean;
  /** Form only: show just the Guidance disclosure (no label, no input box). Stored data and exports are unchanged. */
  noInput?: boolean;
  /** The label stays for screen readers but is not shown (the heading above the field already names it). */
  srOnlyLabel?: boolean;
  /** A subsection-level "Not sure – I need help" request. Active (true) means unresolved. */
  helpRequest?: boolean;
  /** Hide the suggestion list in the entity picker. */
  noSuggestions?: boolean;
  /**
   * "select": a single-select control with the group entities (controllers).
   * "dropdown": the usual entity picker, but "Choose an existing entity" is a dropdown (group entities plus existing entries).
   */
  ui?: "select" | "dropdown";
}

export interface CollectionDef {
  kind: "collection";
  id: string;
  label: string;
  itemLabel: string;
  addLabel?: string;
  /** Field id whose value titles each card. */
  titleField?: string;
  items: Item[];
  min?: number;
  activeWhen?: Cond;
  covers?: string[];
  added?: boolean;
  workflow?: WorkflowOwner;
  workflowNote?: string;
  help?: Help;
  /** Compact record cards: restrained add/remove links, no reordering controls. */
  compact?: boolean;
  /** Each record is an expandable block with a plus/minus indicator. */
  collapsible?: boolean;
  /** One expandable "Guidance" shown inside each record. */
  guidance?: string;
  /** Top-level list that opens with its first entry already present (created once if the list is empty and the user may edit). */
  startWithOne?: boolean;
}

export type InfoBlock =
  | "text"
  | "scales"
  | "matrix"
  | "riskLegend"
  | "riskExamples"
  | "versionHistory"
  | "provenance"
  | "screeningOutcomes"
  | "suggestion"
  | "q5table"
  | "riskSummary"
  | "consultFlag"
  | "govStatus"
  | "screeningSubmit"
  | "pending";

export interface InfoDef {
  kind: "info";
  id: string;
  block: InfoBlock;
  title?: string;
  body?: string;
  /** For block "text": a collapsed "Guidance" under the heading. */
  guidance?: { example?: string; sourceText?: string };
  covers?: string[];
  activeWhen?: Cond;
  added?: boolean;
  /** For block "pending": the stage that will deliver this function. */
  pendingStage?: number;
  /** For block "suggestion": the screening question ("q1" ... "q7"). For "govStatus": "screening" | "opinion" | "decision". */
  ref?: string;
}

export type Item = FieldDef | CollectionDef | InfoDef;

export interface SubsectionDef {
  id: string;
  stage: string;
  title: string;
  /** One sentence shown in navigation and the help panel. */
  summary: string;
  intro?: string;
  help?: Help;
  items: Item[];
  activeWhen?: Cond;
  covers?: string[];
  /**
   * "field" (default): per-question answer options.
   * "none": no answer-option controls.
   * "help": one subsection-level "Not sure – I need help" request instead of per-question options.
   */
  answerControls?: "field" | "none" | "help";
  /** Do not show the collapsible "About this section" panel. */
  noAbout?: boolean;
  /** With noAbout: show the text of the "About this section" panel as a collapsed "Guidance" under the section heading instead. */
  guidanceInsteadOfAbout?: boolean;
}

export interface StageDef {
  id: string;
  title: string;
  description: string;
  subsections: SubsectionDef[];
}
