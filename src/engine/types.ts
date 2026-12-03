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

export interface Quote {
  text: string;
  start: number;
  end: number;
}

export interface Item {
  id: string;
  label: Label;
  category: Category;
  decisionKey?: DecisionKey;
  /** Short category name, for example "Deadline". Never a paraphrase of the request. */
  title: string;
  /** Null only for Missing items. */
  quote: Quote | null;
  /** Additional verified quotes used by conflict items. */
  relatedQuotes?: Quote[];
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
}

export interface Analysis {
  input: string;
  items: Item[];
  questions: Question[];
  brief: string;
  checklist: ChecklistRow[];
  stats: { confirmed: number; unclear: number; missing: number };
}

export interface BriefOptions {
  showSourceQuotes?: boolean;
}
