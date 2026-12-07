import { escapeRegex } from './text';
import type { DecisionKey, Priority } from './types';

export type VagueGroup = 'style' | 'scope' | 'time' | 'budget' | 'quality';

export interface VagueTerm {
  id: string;
  pattern: RegExp;
  /** When set, the quote is this submatch of the overall pattern. */
  quotePattern?: RegExp;
  group: VagueGroup;
  reason: string;
  question: string;
  priority: Priority;
  linksTo?: DecisionKey;
}

const styleReason =
  "is a style word; it doesn't say what the design should look like.";
const scopeReason = "is a scope word; it doesn't say what is included.";
const timeReason = "is a speed word; it isn't a date or duration.";
const timeQuestion =
  'What is the exact deadline (date), and are there milestones?';
const budgetReason = "is relative; it isn't a figure.";
const budgetQuestion = 'What is the budget or price range for this work?';
const qualityReason =
  "is a quality word; it doesn't say how it will be measured.";

/**
 * Common references the extractor can recognise after "like" or "similar to".
 * Keeping a list avoids treating ordinary phrases such as "like members" as a
 * brand reference.
 */
const REFERENCE_BRANDS = [
  'Airbnb',
  'Amazon',
  'Apple',
  'Asos',
  'Booking.com',
  'Deliveroo',
  'eBay',
  'Etsy',
  'Figma',
  'H&M',
  'Monzo',
  'Netflix',
  'Nike',
  'Notion',
  'Revolut',
  'Shopify',
  'Spotify',
  'Stripe',
  'Uber',
  'WordPress',
  'Zara',
];

const BRAND_REFERENCE = new RegExp(
  `\\b(?:like|similar to)\\s+(?:${REFERENCE_BRANDS.map(escapeRegex).join('|')})\\b`,
  'iu',
);

/**
 * Data-only dictionary. Patterns are applied case-insensitively and with
 * Unicode support by the extractor. Keep entries specific: a phrase that is
 * contained in a longer entry is dropped during extraction.
 */
export const VAGUE_TERMS: VagueTerm[] = [
  {
    id: 'style-modern',
    pattern: /\bmodern\b/iu,
    group: 'style',
    reason: styleReason,
    question:
      'What does "modern" mean for you? Please share 2-3 example sites you like.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-clean',
    pattern: /\bclean\b/iu,
    group: 'style',
    reason: styleReason,
    question:
      'What does "clean" look like to you? Please share a site you admire.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-minimal',
    pattern: /\bminimal(?:ist)?\b/iu,
    group: 'style',
    reason: styleReason,
    question: 'What does "minimal" allow? Please share a reference.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-sleek',
    pattern: /\bsleek\b/iu,
    group: 'style',
    reason: styleReason,
    question: 'What does "sleek" mean here? A reference would help.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-professional',
    pattern: /\bprofessional\b/iu,
    group: 'style',
    reason: styleReason,
    question:
      'What should feel professional about it? Please share an example.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-premium',
    pattern: /\bpremium\b/iu,
    group: 'style',
    reason: styleReason,
    question:
      'What does "premium" mean for this audience? Please share a reference.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-nice',
    pattern: /\bnice\b/iu,
    group: 'style',
    reason: styleReason,
    question:
      'What would make the result feel "nice" to you? Please share an example.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-beautiful',
    pattern: /\bbeautiful\b/iu,
    group: 'style',
    reason: styleReason,
    question:
      'What does "beautiful" mean for this project? Please share 2-3 references.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-attractive',
    pattern: /\battractive\b/iu,
    group: 'style',
    reason: styleReason,
    question: 'What should make it attractive? Please share a reference.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-user-friendly',
    pattern: /\buser[-\s]friendly\b/iu,
    group: 'style',
    reason: styleReason,
    question:
      'Which tasks must be easy, and for which user? Please share an example.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-intuitive',
    pattern: /\bintuitive\b/iu,
    group: 'style',
    reason: styleReason,
    question: 'Which flow must feel intuitive, and for which user?',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-elegant',
    pattern: /\belegant\b/iu,
    group: 'style',
    reason: styleReason,
    question: 'What does "elegant" mean here? Please share a reference.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-like-brand',
    pattern: BRAND_REFERENCE,
    group: 'style',
    reason: styleReason,
    question:
      'Which parts of that reference should we follow, and which should we avoid?',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'style-similar-to',
    pattern: /\bsimilar to\b/iu,
    group: 'style',
    reason: styleReason,
    question: 'What should be similar? Please name the specific qualities.',
    priority: 'medium',
    linksTo: 'design_branding',
  },
  {
    id: 'scope-simple',
    pattern: /\bsimple\b/iu,
    group: 'scope',
    reason: scopeReason,
    question:
      'What does "simple" include? Which features are essential and which can wait?',
    priority: 'high',
    linksTo: 'features',
  },
  {
    id: 'scope-basic',
    pattern: /\bbasic\b/iu,
    group: 'scope',
    reason: scopeReason,
    question:
      'What does "basic" include? Which features are essential and which can wait?',
    priority: 'high',
    linksTo: 'features',
  },
  {
    id: 'scope-standard',
    pattern: /\bstandard\b/iu,
    group: 'scope',
    reason: scopeReason,
    question:
      'What does a "standard" version include, and what is out of scope?',
    priority: 'high',
    linksTo: 'features',
  },
  {
    id: 'scope-a-few',
    pattern: /\ba few\b/iu,
    group: 'scope',
    reason: scopeReason,
    question: 'How many is "a few"? Please give the number and the names.',
    priority: 'high',
    linksTo: 'features',
  },
  {
    id: 'scope-some',
    pattern: /\bsome\b/iu,
    group: 'scope',
    reason: scopeReason,
    question: 'Which items do you mean by "some"? Please list them.',
    priority: 'high',
    linksTo: 'features',
  },
  {
    id: 'scope-etc',
    pattern: /\betc\.?\b/iu,
    group: 'scope',
    reason: scopeReason,
    question: 'The list ends with "etc." What else is included?',
    priority: 'high',
    linksTo: 'features',
  },
  {
    id: 'scope-and-so-on',
    pattern: /\band so on\b/iu,
    group: 'scope',
    reason: scopeReason,
    question: 'The list ends with "and so on". What else is included?',
    priority: 'high',
    linksTo: 'features',
  },
  {
    id: 'scope-everything',
    pattern:
      /\b(?:with|including|include|add|need|needs|has|have)\s+everything\b|\beverything\s+(?:included|needed|possible)\b/iu,
    quotePattern: /\beverything\b/iu,
    group: 'scope',
    reason: scopeReason,
    question:
      'What does "everything" cover? Please list what must be included.',
    priority: 'high',
    linksTo: 'features',
  },
  {
    id: 'scope-all-features',
    pattern: /\ball\s+(?:the\s+)?features\b/iu,
    group: 'scope',
    reason: scopeReason,
    question:
      'Which features do you mean by "all features"? Please list them.',
    priority: 'high',
    linksTo: 'features',
  },
  {
    id: 'scope-stuff',
    pattern: /\bstuff\b/iu,
    group: 'scope',
    reason: scopeReason,
    question: 'Which specific items do you mean by "stuff"?',
    priority: 'high',
    linksTo: 'features',
  },
  {
    id: 'scope-whatever',
    pattern: /\bwhatever\b/iu,
    group: 'scope',
    reason: scopeReason,
    question: 'What should be included, and what should be left out?',
    priority: 'high',
    linksTo: 'features',
  },
  {
    id: 'time-asap',
    pattern: /\bASAP\b/iu,
    group: 'time',
    reason: timeReason,
    question: timeQuestion,
    priority: 'high',
    linksTo: 'deadline',
  },
  {
    id: 'time-as-soon-as-possible',
    pattern: /\bas soon as possible\b/iu,
    group: 'time',
    reason: timeReason,
    question: timeQuestion,
    priority: 'high',
    linksTo: 'deadline',
  },
  {
    id: 'time-quickly',
    pattern: /\bquickly\b/iu,
    group: 'time',
    reason: timeReason,
    question: timeQuestion,
    priority: 'high',
    linksTo: 'deadline',
  },
  {
    id: 'time-fast',
    pattern: /\bfast\b/iu,
    group: 'time',
    reason: timeReason,
    question: timeQuestion,
    priority: 'high',
    linksTo: 'deadline',
  },
  {
    id: 'time-soon',
    pattern: /\bsoon\b/iu,
    group: 'time',
    reason: timeReason,
    question: timeQuestion,
    priority: 'high',
    linksTo: 'deadline',
  },
  {
    id: 'time-urgent',
    pattern: /\burgent(?:ly)?\b/iu,
    group: 'time',
    reason: timeReason,
    question: timeQuestion,
    priority: 'high',
    linksTo: 'deadline',
  },
  {
    id: 'time-next-week',
    pattern: /\bnext week\b/iu,
    group: 'time',
    reason: timeReason,
    question: 'Which date next week should it be delivered?',
    priority: 'high',
    linksTo: 'deadline',
  },
  {
    id: 'time-end-of-month',
    pattern: /\bend of (?:the )?month\b/iu,
    group: 'time',
    reason: timeReason,
    question: 'Which date is "end of month"? Please give a day.',
    priority: 'high',
    linksTo: 'deadline',
  },
  {
    id: 'time-timely',
    pattern: /\bin a timely manner\b/iu,
    group: 'time',
    reason: timeReason,
    question: timeQuestion,
    priority: 'high',
    linksTo: 'deadline',
  },
  {
    id: 'budget-cheap',
    pattern: /\bcheap\b/iu,
    group: 'budget',
    reason: budgetReason,
    question: budgetQuestion,
    priority: 'high',
    linksTo: 'budget',
  },
  {
    id: 'budget-low',
    pattern: /\blow budget\b/iu,
    group: 'budget',
    reason: budgetReason,
    question: budgetQuestion,
    priority: 'high',
    linksTo: 'budget',
  },
  {
    id: 'budget-affordable',
    pattern: /\baffordable\b/iu,
    group: 'budget',
    reason: budgetReason,
    question: budgetQuestion,
    priority: 'high',
    linksTo: 'budget',
  },
  {
    id: 'budget-reasonable',
    pattern: /\breasonable\b/iu,
    group: 'budget',
    reason: budgetReason,
    question: budgetQuestion,
    priority: 'high',
    linksTo: 'budget',
  },
  {
    id: 'budget-within-budget',
    pattern: /\bwithin budget\b/iu,
    group: 'budget',
    reason: budgetReason,
    question: budgetQuestion,
    priority: 'high',
    linksTo: 'budget',
  },
  {
    id: 'quality-robust',
    pattern: /\brobust\b/iu,
    group: 'quality',
    reason: qualityReason,
    question:
      'What must the system survive or handle for you to call it robust?',
    priority: 'medium',
    linksTo: 'definition_of_done',
  },
  {
    id: 'quality-scalable',
    pattern: /\bscalable\b/iu,
    group: 'quality',
    reason: qualityReason,
    question: 'What growth must it handle, and by when?',
    priority: 'medium',
    linksTo: 'definition_of_done',
  },
  {
    id: 'quality-secure',
    pattern: /\bsecure\b/iu,
    group: 'quality',
    reason: qualityReason,
    question: 'Which security standard or check must it pass?',
    priority: 'medium',
    linksTo: 'definition_of_done',
  },
  {
    id: 'quality-seamless',
    pattern: /\bseamless\b/iu,
    group: 'quality',
    reason: qualityReason,
    question: 'Which flow must be seamless? What would break it?',
    priority: 'medium',
    linksTo: 'definition_of_done',
  },
  {
    id: 'quality-high-quality',
    pattern: /\bhigh[-\s]quality\b/iu,
    group: 'quality',
    reason: qualityReason,
    question:
      'What does high quality mean for this project? Please give a test or example.',
    priority: 'medium',
    linksTo: 'definition_of_done',
  },
  {
    id: 'quality-works-well',
    pattern: /\bworks? well\b/iu,
    group: 'quality',
    reason: qualityReason,
    question: 'On which devices and tasks must it work well?',
    priority: 'medium',
    linksTo: 'definition_of_done',
  },
  {
    id: 'quality-perfect',
    pattern: /\bperfect\b/iu,
    group: 'quality',
    reason: qualityReason,
    question: 'What would "perfect" look like, and what is acceptable?',
    priority: 'medium',
    linksTo: 'definition_of_done',
  },
  {
    id: 'quality-production-ready',
    pattern: /\bproduction[-\s]ready\b/iu,
    group: 'quality',
    reason: qualityReason,
    question: 'What must be true before this is production-ready?',
    priority: 'medium',
    linksTo: 'definition_of_done',
  },
  {
    id: 'quality-bug-free',
    pattern: /\bbug[-\s]free\b/iu,
    group: 'quality',
    reason: qualityReason,
    question: 'Which tests define "bug-free" for you?',
    priority: 'medium',
    linksTo: 'definition_of_done',
  },
];
