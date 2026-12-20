/** Shared between the browser app and the node side. No runtime imports. */

export type Tone =
  "accent" | "gold" | "green" | "purple" | "blue" | "amber" | "gray" | "red";

export interface ScoreItem {
  id: string;
  label: string;
  max: number;
  /** What a full score looks like. Rendered in the rubric table. */
  fullCredit?: string;
}

export interface ScoreGroup {
  id: string;
  title: string;
  items: ScoreItem[];
}

export interface ObservationItem {
  id: string;
  label: string;
  /** Marks a negative / red-flag observation. The UI styles it, but it does not affect scoring. */
  negative?: boolean;
  /** Renders a free-text input with this observation; the value is stored in `manual[item.id]`. */
  input?: boolean;
  inputPlaceholder?: string;
}

export interface ObservationGroup {
  id: string;
  title: string;
  items: ObservationItem[];
}

export type RecordFieldType = "text" | "textarea";

export interface RecordField {
  id: string;
  label: string;
  /** Defaults to `textarea` when omitted. */
  type?: RecordFieldType;
  placeholder?: string;
}

export interface Band {
  min: number;
  max: number;
  label: string;
  tone: Tone;
}

export interface Scorecard {
  version: 1;
  max: number;
  groups: ScoreGroup[];
  bands: Band[];
  /** Optional on-site observation checklist rendered in the scorecard dock. */
  observations?: ObservationGroup[];
  /** Optional per-question manual record fields rendered in the scorecard dock. */
  recordFields?: RecordField[];
}

export type ModuleKind = "scored" | "playbook";

export interface ModuleAttach {
  tags?: string[];
  questionIds?: string[];
}

export interface ModuleManifest {
  id: string;
  title: string;
  kind: ModuleKind;
  attach?: ModuleAttach;
  /** Collapse the attached module by default in the question page. */
  collapsed?: boolean;
}

/** A module's own scorecard: groups only; bands and observations come from the host question. */
export interface ModuleScorecard {
  version: 1;
  max: number;
  groups: ScoreGroup[];
}

export interface AttachedModuleMeta {
  id: string;
  title: string;
  kind: ModuleKind;
  collapsed?: boolean;
  /** Chapters from the module content, used for the shared table of contents. */
  chapters?: Chapter[];
}

export interface QuestionTestingInfo {
  fileCount: number;
  bytes: number;
}

export interface QuestionFrontmatter {
  title: string;
  subtitle?: string;
  /** Job role this question belongs to. Each question has at most one role. */
  role?: string;
  /** Localized title keyed by standard i18n language codes, e.g. zh, en. */
  titleI18n?: Record<string, string>;
  /** Localized subtitle keyed by standard i18n language codes, e.g. zh, en. */
  subtitleI18n?: Record<string, string>;
  /** L1..L5 */
  level?: string;
  /** Senior / Mid / … */
  levelLabel?: string;
  duration?: string;
  stack?: string;
  format?: string;
  tags?: string[];
  summary?: string;
}

export interface Chapter {
  id: string;
  title: string;
  /** Second-level headings nested under this chapter. */
  children?: Chapter[];
}

export interface QuestionLanguageTab {
  /** Display label shown on the Tab, e.g. 中文, English. */
  label: string;
  /** Normalized i18n language code from the Tab's lang prop, e.g. zh, en. */
  lang?: string;
}

export interface QuestionMeta extends QuestionFrontmatter {
  id: string;
  tags: string[];
  chapters: Chapter[];
  /** Language tabs found in the question statement, used to connect labels to lang codes. */
  statementLanguages?: QuestionLanguageTab[];
  scorecard: Scorecard;
  /** Automatically attached shared modules, in load order. */
  modules?: AttachedModuleMeta[];
  /** Present when `questions/<id>/testing/` contains files. */
  testing?: QuestionTestingInfo;
}

export interface ScoreNote {
  score: number | null;
  note?: string;
}

export interface RecordNotes {
  pros: string;
  cons: string;
  questions: string;
}

export interface ScoreRecord {
  schemaVersion: 1;
  questionId: string;
  questionTitle: string;
  candidate: string;
  interviewer: string;
  /** yyyy-mm-dd */
  date: string;
  /** HH:mm */
  time: string;
  scores: Record<string, ScoreNote>;
  notes: RecordNotes;
  /** On-site observation item ids -> checked. */
  checks?: Record<string, boolean>;
  /** Manual record field ids -> text. */
  manual?: Record<string, string>;
  createdAt: string;
  updatedAt: string;
}

export interface RecordSummary {
  id: string;
  questionId: string;
  questionTitle: string;
  candidate: string;
  interviewer: string;
  date: string;
  time: string;
  total: number;
  max: number;
  band: string;
  tone: Tone;
  updatedAt: string;
}

export type ExportFormat = "json" | "md" | "html";

export interface KitConfig {
  title?: string;
  description?: string;
  /** Project repository URL, linked from the header when set. */
  repoUrl?: string;
  /**
   * Version shown next to the brand in the header. Defaults to the `version`
   * field of the project's package.json; hidden when neither is set.
   */
  version?: string;
  /** Port of the packaged/release build. */
  port?: number;
  /** Port used by `zhumo dev`. Defaults to 5901. */
  devPort?: number;
  open?: boolean;
  tags?: Record<string, { color?: string; label?: string }>;
  templatesDir?: string;
}
