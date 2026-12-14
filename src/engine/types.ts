export type Label = 'confirmed' | 'unclear' | 'missing';

export type Category =
  | 'deliverable'
  | 'feature'
  | 'constraint'
  | 'date'
  | 'responsibility'
  | 'budget'
  | 'platform'
  | 'quantity'
  | 'decision'
  | 'conflict';

export type DecisionKey =
  | 'pages_screens'
  | 'features'
  | 'content_provider'
  | 'design_branding'
  | 'platform_tech'
  | 'deadline'
  | 'budget'
  | 'revisions'
  | 'definition_of_done'
  | 'hosting_maintenance';

export type Priority = 'high' | 'medium' | 'low';

export type SourceKind =
  'email' | 'call' | 'whatsapp' | 'document' | 'reply' | 'other';

export interface SourceInput {
  id: string;
  label: string;
  kind: SourceKind;
  text: string;
}

export interface Quote {
  text: string;
  start: number;
  end: number;
}

/** A quote paired with the source it came from. */
export interface SourceQuote {
  quote: Quote;
  sourceId: string;
  sourceLabel: string;
}

export interface Item {
  id: string;
  label: Label;
  category: Category;
  decisionKey?: DecisionKey;
  projectCategory?: string;
  reviewedText?: string;
  /** Short category name, for example "Deadline". Never a paraphrase of the request. */
  title: string;
  /** Null only for Missing items. */
  quote: Quote | null;
  /** Additional verified quotes used by conflict items. */
  relatedQuotes?: Quote[];
  /** Verified related quotes with their source labels, for multi-source intake. */
  relatedSourceQuotes?: SourceQuote[];
  /** Which source this item came from. Absent on legacy single-source items. */
  sourceId?: string;
  /** Human-readable source label, copied into brief and checklist output. */
  sourceLabel?: string;
  reason: string;
  source: 'rules' | 'ai';
  origin: 'request' | 'reply';
  resolvedByReply?: boolean;
  /** Internal question seed; display text is produced in questions.ts. */
  suggestedQuestion?: string;
  /** Used for ordering questions and checklist context. */
  priority?: Priority;
}

export interface Question {
  id: string;
  text: string;
  priority: Priority;
  itemId: string;
  include: boolean;
}

export interface ChecklistRow {
  id: string;
  text: string;
  done: boolean;
  confirmed: boolean;
  sourceLabel?: string;
}

export interface Analysis {
  originalItems?: Item[];
  reviewChanges?: Record<
    string,
    { status: Label | 'irrelevant'; text: string }
  >;
  replyRounds?: {
    text: string;
    appliedAt: string;
    before: number;
    after: number;
    changes: string[];
  }[];
  input: string;
  items: Item[];
  questions: Question[];
  brief: string;
  checklist: ChecklistRow[];
  stats: { confirmed: number; unclear: number; missing: number };
  /** Count of AI-suggested items dropped or blocked by conservative merge. */
  aiBlockedCount?: number;
  /** Present when the analysis was built from more than one source. */
  sources?: SourceInput[];
}

export interface BriefOptions {
  projectCategory?: string;
  showSourceQuotes?: boolean;
  multiSource?: boolean;
}
