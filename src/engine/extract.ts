import { isImpossibleCalendarDate } from './calendar';
import { makeQuote, findAll, rangesOverlap, uniqueBy } from './text';
import type { Category, DecisionKey, Item, Priority, Quote } from './types';
import { VAGUE_TERMS } from './vagueTerms';

interface ExtractRule {
  category: Category;
  title: string;
  pattern: RegExp;
  reason: string;
  decisionKey?: DecisionKey;
  /** Reject a textual match whose surrounding context is unrelated. */
  accepts?: (input: string, start: number, end: number) => boolean;
}

const PAYMENT_CONTEXT =
  /\b(?:accept(?:ing|ed)?|takes?|taking|took|process(?:ing|ed)?|pay(?:ing|ment|ments)?|debit|credit|checkout|upi|visa|mastercard|amex|razorpay|stripe|paypal)\b/i;

/**
 * "Cards" alone is ambiguous. Only read it as a payment method near payment
 * words, and never for business, gift or playing cards.
 */
function isCardPayment(input: string, start: number, end: number): boolean {
  const before = input.slice(Math.max(0, start - 40), start);
  if (/\b(?:business|gift|loyalty|playing|post|index)\s*$/i.test(before)) {
    return false;
  }
  const context = input.slice(
    Math.max(0, start - 60),
    Math.min(input.length, end + 40),
  );
  return PAYMENT_CONTEXT.test(context);
}

const DELIVERABLE_RULES: ExtractRule[] = [
  ['web app', 'Web app', /\bweb\s?app\b/iu],
  [
    'video',
    'Video',
    /\b(?:promotional |promo |training |product )?video(?: editing)?\b/iu,
  ],
  [
    'writing',
    'Writing',
    /\b(?:content writing|copywriting|article|blog post)\b/iu,
  ],
  ['graphic', 'Graphic design', /\b(?:poster|brochure|graphic design)\b/iu],
  ['mobile app', 'Mobile app', /\bmobile\s+app\b/iu],
  ['website', 'Website', /\bweb\s?site\b/iu],
  ['landing page', 'Landing page', /\blanding\s+page\b/iu],
  ['e-commerce site', 'E-commerce site', /\be-?commerce\s+site\b/iu],
  ['e-commerce', 'E-commerce', /\be-?commerce\b/iu],
  ['online store', 'Online store', /\bonline\s+store\b/iu],
  ['store', 'Store', /\bstore\b/iu],
  ['shop', 'Shop', /\bshop\b/iu],
  ['dashboard', 'Dashboard', /\bdashboard\b/iu],
  ['portal', 'Portal', /\bportal\b/iu],
  ['blog', 'Blog', /\bblog\b/iu],
  ['portfolio', 'Portfolio', /\bportfolio\b/iu],
  ['logo', 'Logo', /\blogo\b/iu],
  ['branding', 'Branding', /\bbranding\b/iu],
  ['API', 'API', /\bapi\b/iu],
  ['plugin', 'Plugin', /\bplugin\b/iu],
  ['chatbot', 'Chatbot', /\bchatbot\b/iu],
  ['admin panel', 'Admin panel', /\badmin\s+panel\b/iu],
  ['CRM', 'CRM', /\bcrm\b/iu],
  ['app', 'App', /\bapp\b/iu],
].map(([, label, pattern]) => ({
  category: 'deliverable' as const,
  title: String(label),
  pattern: pattern as RegExp,
  reason: 'The request names this deliverable.',
}));

const DELIVERABLE_MODIFIERS = new Set([
  'online',
  'mobile',
  'web',
  'personal',
  'business',
  'company',
  'custom',
  'ecommerce',
  'e-commerce',
  'static',
  'single-page',
  'one-page',
  'multi-page',
]);

/**
 * Include up to two modifier words immediately before a deliverable, so
 * "online shop" is quoted as "online shop" rather than "shop". Offsets still
 * address the original input.
 */
function extendDeliverableStart(input: string, start: number): number {
  let nextStart = start;
  let added = 0;

  while (added < 2) {
    let cursor = nextStart;
    while (cursor > 0 && /\s/.test(input[cursor - 1] ?? '')) cursor -= 1;
    if (cursor === nextStart) break;

    let wordStart = cursor;
    while (wordStart > 0 && /[A-Za-z-]/.test(input[wordStart - 1] ?? '')) {
      wordStart -= 1;
    }

    const word = input.slice(wordStart, cursor).toLowerCase();
    if (!DELIVERABLE_MODIFIERS.has(word)) break;

    nextStart = wordStart;
    added += 1;
  }

  return nextStart;
}

const FEATURE_RULES: ExtractRule[] = [
  ['Login', /\blog(?:\s|-)?in\b/iu],
  ['Sign-up', /\bsign(?:\s|-)?up\b/iu],
  ['Authentication', /\bauthentication\b/iu],
  [
    'User accounts',
    /\buser\s+accounts?\b|\b(?:users?|customers?)\s+(?:(?:will|can|shall|should|must|need|needs|require|requires|want|wants)\s+)?accounts?\b/iu,
  ],
  ['Payments', /\bpayments?\b/iu],
  ['UPI', /\bupi\b/iu],
  ['Online orders', /\bonline\s+orders?\b/iu],
  ['Checkout', /\bcheckout\b/iu],
  ['Stripe', /\bstripe\b/iu],
  ['Razorpay', /\brazorpay\b/iu],
  ['PayPal', /\bpaypal\b/iu],
  ['Contact form', /\bcontact\s+form\b/iu],
  ['Search', /\bsearch\b(?!\s+engine)/iu],
  ['Booking', /\bbookings?\b/iu],
  ['Appointments', /\bappointments?\b/iu],
  ['Schedules', /\bschedules?\b/iu],
  ['Cart', /\bcart\b/iu],
  ['CMS', /\bcms\b/iu],
  ['Notifications', /\bnotifications?\b/iu],
  ['Chat', /\bchat\b/iu],
  ['Analytics', /\banalytics\b/iu],
  ['Multi-language', /\bmulti[-\s]?language\b/iu],
  ['Dark mode', /\bdark\s+mode\b/iu],
  ['Newsletter', /\bnewsletter\b/iu],
  ['User roles', /\buser\s+roles?\b/iu],
  ['Reports', /\breports?\b/iu],
  ['Export', /\bexport\b/iu],
].map(([title, pattern]) => ({
  category: 'feature' as const,
  title: String(title),
  pattern: pattern as RegExp,
  reason: 'The request names this feature.',
  decisionKey: 'features' as const,
}));

FEATURE_RULES.push({
  category: 'feature',
  title: 'Card payments',
  pattern:
    /\bcard\s+payments?\b|\bcards?\s+checkout\b|\b(?:debit|credit)\s+cards?\b|\bcards?\b/iu,
  reason: 'The request names this feature.',
  decisionKey: 'features',
  accepts: isCardPayment,
});

const NUMBER_WORDS =
  'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty|a|an';

const NUMBER = `(?:\\d+|${NUMBER_WORDS})`;

const MONTHS =
  'Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?';
const DAY = '\\d{1,2}(?:st|nd|rd|th)?';
const FESTIVALS =
  "Diwali|Holi|Eid|Christmas|New Year(?:'s|’s)?(?: Day| Eve)?|Dussehra|Navratri|Onam|Pongal|Baisakhi|Raksha Bandhan";

const RANGE_SEPARATOR = '(?:-|–|—|to)';
const NOT_A_DATE_UNIT =
  '(?!\\s*(?:pages?|screens?|sections?|weeks?|days?|months?|hours?|minutes?|products?|users?|revisions?|rounds?|lakhs?|lacs?|crores?|cr|thousand|millions?|mn|k\\b|m\\b|usd|inr|eur|gbp|rupees?|dollars?|euros?|pounds?|staff|members?|people|employees?|items?|locations?|units?|orders?|seats?|licen[cs]es?|support|%))';
const DATE_CONTEXT =
  /\b(?:by|before|due|deadline|launch|deliver(?:y|ed)?|go\s+live|ready|complete|finish|start|live|on|until|around|within|in|milestone|date)\b/i;

/**
 * A bare numeric range is only a deadline when the surrounding clause reads
 * like a date or carries an explicit year. This keeps "Scored 10/15" and
 * "10-15 staff" out of the Timeline.
 */
function hasDateContext(input: string, start: number, end: number): boolean {
  const text = input.slice(start, end);
  if (/\b\d{1,2}[/.]\d{1,2}[/.]\d{2,4}\b/u.test(text)) return true;
  const context = input.slice(
    Math.max(0, start - 40),
    Math.min(input.length, end + 40),
  );
  return DATE_CONTEXT.test(context);
}

const DATE_RULES: ExtractRule[] = [
  {
    category: 'date',
    title: 'Deadline',
    pattern: /\b\d{4}-\d{2}-\d{2}\b/gu,
    reason: 'The request gives this date.',
    decisionKey: 'deadline',
  },
  {
    category: 'date',
    title: 'Deadline',
    pattern: new RegExp(
      `\\b\\d{1,2}[/.]\\d{1,2}(?:[/.]\\d{2,4})?\\b${NOT_A_DATE_UNIT}`,
      'gu',
    ),
    reason: 'The request gives this date.',
    decisionKey: 'deadline',
    accepts: hasDateContext,
  },
  {
    category: 'date',
    title: 'Deadline',
    pattern: /\b\d{1,2}-\d{1,2}-\d{2,4}\b/gu,
    reason: 'The request gives this date.',
    decisionKey: 'deadline',
    accepts: hasDateContext,
  },
  {
    // Only accept a bare dash range when one side has to be a day, so a
    // quantity or budget range such as "5-10 pages" is not read as a date.
    category: 'date',
    title: 'Deadline',
    pattern: new RegExp(
      `\\b(?:(?:1[3-9]|2\\d|3[01])-(?:0?[1-9]|1[0-2])|(?:0?[1-9]|1[0-2])-(?:1[3-9]|2\\d|3[01]))\\b${NOT_A_DATE_UNIT}`,
      'gu',
    ),
    reason: 'The request gives this date.',
    decisionKey: 'deadline',
    accepts: hasDateContext,
  },
  {
    category: 'date',
    title: 'Deadline',
    pattern: new RegExp(
      `\\b${DAY}\\s+(?:${MONTHS})(?:,?\\s+\\d{4})?\\b`,
      'giu',
    ),
    reason: 'The request gives this date.',
    decisionKey: 'deadline',
  },
  {
    category: 'date',
    title: 'Deadline',
    pattern: new RegExp(
      `\\b(?:${MONTHS})\\s+${DAY}(?:,?\\s+\\d{4})?\\b`,
      'giu',
    ),
    reason: 'The request gives this date.',
    decisionKey: 'deadline',
  },
  {
    category: 'date',
    title: 'Deadline',
    pattern: new RegExp(
      `\\b(?:in|by|before|during|around|on)\\s+(?:${MONTHS})\\b`,
      'giu',
    ),
    reason: 'The request gives this month as the deadline.',
    decisionKey: 'deadline',
  },
  {
    category: 'date',
    title: 'Deadline',
    pattern: new RegExp(
      `\\b(?:by|before|for|on|during|around)\\s+(?:${FESTIVALS})\\b`,
      'giu',
    ),
    reason: 'The request gives this occasion as the deadline.',
    decisionKey: 'deadline',
  },
  {
    category: 'date',
    title: 'Deadline',
    pattern:
      /\b(?:by|before|due|on)\s+(?:Mon|Tues|Wednes|Thurs|Fri|Satur|Sun)day\b/giu,
    reason: 'The request gives this deadline.',
    decisionKey: 'deadline',
  },
  {
    category: 'date',
    title: 'Deadline',
    pattern: new RegExp(
      `\\b(?:in|within)\\s+${NUMBER}(?:\\s*${RANGE_SEPARATOR}\\s*${NUMBER})?\\s+(?:days?|weeks?|months?)\\b`,
      'giu',
    ),
    reason: 'The request gives this duration.',
    decisionKey: 'deadline',
    accepts: hasDateContext,
  },
  {
    category: 'date',
    title: 'Deadline',
    pattern: new RegExp(
      `\\b${NUMBER}\\s*${RANGE_SEPARATOR}\\s*${NUMBER}\\s+(?:days?|weeks?|months?)\\b`,
      'giu',
    ),
    reason: 'The request gives this duration.',
    decisionKey: 'deadline',
    accepts: hasDateContext,
  },
];

const QUANTITY_NOUNS: Record<
  string,
  { title: string; decisionKey?: DecisionKey }
> = {
  page: { title: 'Page count', decisionKey: 'pages_screens' },
  pages: { title: 'Page count', decisionKey: 'pages_screens' },
  screen: { title: 'Screen count', decisionKey: 'pages_screens' },
  screens: { title: 'Screen count', decisionKey: 'pages_screens' },
  section: { title: 'Section count', decisionKey: 'pages_screens' },
  sections: { title: 'Section count', decisionKey: 'pages_screens' },
  second: { title: 'Duration' },
  seconds: { title: 'Duration' },
  minute: { title: 'Duration' },
  minutes: { title: 'Duration' },
  word: { title: 'Word count' },
  words: { title: 'Word count' },
  concepts: { title: 'Concept count' },
  concept: { title: 'Concept count' },
  language: { title: 'Language count' },
  languages: { title: 'Language count' },
  product: { title: 'Product count' },
  products: { title: 'Product count' },
  user: { title: 'User count' },
  users: { title: 'User count' },
  revision: { title: 'Revision rounds', decisionKey: 'revisions' },
  revisions: { title: 'Revision rounds', decisionKey: 'revisions' },
  round: { title: 'Revision rounds', decisionKey: 'revisions' },
  rounds: { title: 'Revision rounds', decisionKey: 'revisions' },
};

const QUANTITY_PREFIX =
  '(?:(?:about|around|approximately|roughly|up to|at most|no more than|not more than|less than|under|over|more than)\\s+)?';

const QUANTITY_RULE: ExtractRule = {
  category: 'quantity',
  title: 'Quantity',
  pattern: new RegExp(
    `\\b${QUANTITY_PREFIX}(${NUMBER})(?:\\s*${RANGE_SEPARATOR}\\s*(${NUMBER}))?[\\s-]+(${Object.keys(
      QUANTITY_NOUNS,
    ).join('|')})\\b`,
    'giu',
  ),
  reason: 'The request gives this quantity.',
};

const SINGLE_PAGE_RULE: ExtractRule = {
  category: 'quantity',
  title: 'Page count',
  pattern: /\bsingle[-\s]page\b/giu,
  reason: 'The request says the project is a single page.',
  decisionKey: 'pages_screens',
};

const CURRENCY = '(?:₹|Rs\\.?|INR|USD|EUR|GBP|\\$|€|£)';
const CURRENCY_WORD =
  '(?:₹|Rs\\.?|INR|USD|EUR|GBP|\\$|€|£|rupees?|dollars?|euros?|pounds?)';
const AMOUNT = '\\d[\\d,]*(?:\\.\\d+)?';
const SCALE =
  '(?:thousand|thousands|lakhs?|lacs?|crores?|cr|million|millions|mn|k|m)';

const BUDGET_RANGE = `(?:\\s*${RANGE_SEPARATOR}\\s*(?:${CURRENCY}\\s*)?${AMOUNT}(?:\\s?${SCALE})?)?`;
const PER_UNIT_PRICING =
  /\b(?:each|per\s+(?:user|month|year|item|product|unit|seat|licen[cs]e)|unit\s+price|selling\s+price|sale\s+price)\b/i;

/**
 * A currency figure only settles the project budget when it reads like a total,
 * not a per-product or per-user price.
 */
function isProjectBudget(input: string, start: number, end: number): boolean {
  const before = input.slice(Math.max(0, start - 60), start);
  const after = input.slice(end, Math.min(input.length, end + 60));
  if (PER_UNIT_PRICING.test(after)) return false;
  return /\b(?:budget|cost|price|quote|total|spend|fee|pay|payment)\b/i.test(
    `${before} ${after}`,
  );
}

const BUDGET_RULES: ExtractRule[] = [
  {
    category: 'budget',
    title: 'Budget',
    pattern: new RegExp(
      `\\bbetween\\s+(?:${CURRENCY}\\s*)?${AMOUNT}(?:\\s?${SCALE})?(?:\\s?${CURRENCY_WORD})?\\s+and\\s+(?:${CURRENCY}\\s*)?${AMOUNT}(?:\\s?${SCALE})?(?:\\s?${CURRENCY_WORD})?\\b`,
      'giu',
    ),
    reason: 'The request gives a budget range.',
    decisionKey: 'budget',
    accepts: (input, start, end) => {
      if (!isProjectBudget(input, start, end)) return false;
      const before = input.slice(Math.max(0, start - 60), start);
      const range = input.slice(start, end);
      // A nearby budget must not turn "between 3 and 5 pages" into money.
      return (
        new RegExp(CURRENCY_WORD, 'iu').test(range) ||
        /\b(?:budget|cost|price|quote|total|spend|fee|pay|payment)\s*(?:is|was|of|:)?\s*$/i.test(
          before,
        )
      );
    },
  },
  {
    category: 'budget',
    title: 'Budget',
    pattern: new RegExp(
      `${CURRENCY}\\s?${AMOUNT}(?:\\s?${SCALE})?${BUDGET_RANGE}\\b`,
      'giu',
    ),
    reason: 'The request gives a budget figure.',
    decisionKey: 'budget',
    accepts: isProjectBudget,
  },
  {
    category: 'budget',
    title: 'Budget',
    pattern: new RegExp(
      `\\b${AMOUNT}(?:\\s?${SCALE})?${BUDGET_RANGE}\\s?${CURRENCY_WORD}\\b`,
      'giu',
    ),
    reason: 'The request gives a budget figure.',
    decisionKey: 'budget',
    accepts: isProjectBudget,
  },
  {
    category: 'budget',
    title: 'Budget',
    pattern: new RegExp(
      `\\bbudget\\b\\s*(?:of|is|was|:)?\\s*(?:(?:around|about|approximately|roughly|approx\\.?|up\\s+to|max(?:imum)?)\\s*)?(?:${CURRENCY}\\s*)?${AMOUNT}(?:\\s?${SCALE})?${BUDGET_RANGE}(?:\\s?${CURRENCY_WORD})?\\+?`,
      'giu',
    ),
    reason: 'The request gives a budget figure.',
    decisionKey: 'budget',
  },
];

const PLATFORM_RULES: ExtractRule[] = [
  'WordPress',
  'Shopify',
  'Wix',
  'Webflow',
  'React Native',
  'React',
  'Next.js',
  'Vue',
  'Angular',
  'Laravel',
  'Django',
  'Flutter',
  'Node.js',
  'Node',
  'Python',
  'PHP',
  'TypeScript',
  'JavaScript',
  'Squarespace',
  'Magento',
  'WooCommerce',
  'Firebase',
  'Supabase',
  'AWS',
  'Vercel',
].map((platform) => ({
  category: 'platform' as const,
  title: platform,
  pattern:
    platform === 'Next.js'
      ? /\bnext(?:\.js|js)\b/iu
      : platform === 'Node.js'
        ? /\bnode(?:\.js)?\b/iu
        : new RegExp(`\\b${platform.replace('.', '\\.')}\\b`, 'iu'),
  reason: 'The request names this platform.',
  decisionKey: 'platform_tech' as const,
}));

const RESPONSIBILITY_RULE: ExtractRule = {
  category: 'responsibility',
  title: 'Responsibility',
  pattern:
    /\b(?:I|we|you|client|developer|designer|they|customer|owner)\s*(?:'ll|’ll|will|can|shall|should|must|is going to|are going to)\s+(?:provide|send|supply|share|write|handle|manage|host|pay|approve|review)\b/giu,
  reason: 'The request assigns this responsibility.',
};

const DONE_RULE: ExtractRule = {
  category: 'decision',
  title: 'Definition of done',
  pattern:
    /\b(?:done when|acceptance criteria|sign(?:s|ed)?[-\s]?off|approved by|must pass|tested on)\b/giu,
  reason: 'The request states how completion is judged.',
  decisionKey: 'definition_of_done',
};

const DESIGN_RULE: ExtractRule = {
  category: 'constraint',
  title: 'Design input',
  pattern:
    /\b(logo|brand\s+colou?rs?|brand guidelines|figma|mock-?ups?|wireframes?|design files|design provided|style guide)\b/giu,
  reason: 'The request mentions design input.',
  decisionKey: 'design_branding',
};

const HOSTING_RULE: ExtractRule = {
  category: 'constraint',
  title: 'Hosting and maintenance',
  pattern:
    /\b(hosting|domain|maintenance|support after launch|support and maintenance)\b/giu,
  reason: 'The request mentions hosting or maintenance.',
  decisionKey: 'hosting_maintenance',
};

const CONTENT_RULE: ExtractRule = {
  category: 'responsibility',
  title: 'Content',
  pattern:
    /\b(?:text|copy|photos?|images?|videos?|content)\s+(?:(?:will|can|shall|should|must)\s+be\s+)?(?:(?:is|are)\s+)?(?:to be\s+)?(?:provided|supplied|shared|sent)\b/giu,
  reason: 'The request says who provides content.',
  decisionKey: 'content_provider',
};

const PAGE_LIST_RULE: ExtractRule = {
  category: 'quantity',
  title: 'Page list',
  pattern: /\bpages?\s*:\s*[^.\n]+/giu,
  reason: 'The request lists the pages.',
  decisionKey: 'pages_screens',
};

const CONFIRMED_RULES: ExtractRule[] = [
  ...DELIVERABLE_RULES,
  ...FEATURE_RULES,
  ...DATE_RULES,
  SINGLE_PAGE_RULE,
  QUANTITY_RULE,
  ...BUDGET_RULES,
  ...PLATFORM_RULES,
  RESPONSIBILITY_RULE,
  DONE_RULE,
  DESIGN_RULE,
  HOSTING_RULE,
  CONTENT_RULE,
  PAGE_LIST_RULE,
];

const PUNCTUATION_BOUNDARY = /[.!?;:,\n]/;
const HARD_PUNCTUATION_BOUNDARY = /[.!?;:\n]/;
const CONTRAST_BOUNDARY = /\b(?:but|however|yet|although|though|whereas)\s+$/i;
const COORDINATOR_BOUNDARY = /\b(?:and|or|plus)\s+$/i;
const NEW_PREDICATE =
  /\b(?:want|wants|need|needs|will|would|can|could|should|must|is|are|be|use|using|build|create|design|make|add|include|provides?|provide|send|host|handle|pay|deliver|launch|has|have|gets?|get)\b/i;
const NEGATION =
  /\b(?:no|not|never|without|excluding|exclude|except|avoid|skip|omit|drop|remove|lack|lacks|lacking|zero)\b|\b(?:don['’]t|doesn['’]t|didn['’]t|won['’]t|wouldn['’]t|can['’]t|cannot|isn['’]t|aren['’]t|wasn['’]t|weren['’]t)\b/i;
const UNCERTAINTY =
  /\b(?:not sure|unsure|not certain|can['’]t decide|cannot decide|undecided|tbd)\b/i;
const POSTFIX_NEGATION =
  /^\s*(?:is|are|was|were|will\s+be|should\s+be|must\s+be)?\s*(?:not|never)\s+(?:required|needed|included|allowed|wanted|necessary|supported|used|a\s+priority)\b/i;
const POSTFIX_NEGATION_PHRASE =
  /\b(?:not|never)\s+(?:required|needed|included|allowed|wanted|necessary|supported|used|a\s+priority)\b/i;
const POSITIVE_CONTINUATION_AFTER =
  /^\s*(?:instead|rather|but|however|yet|though|although|works?|via|using|use|with|plus|including|includes?|supports?|allows?|is|are|will|would|can|could|should|must|we|i|please)\b/i;
const DEFINITE_LIST_MARKER =
  /\b(?:definitely|certainly|instead|rather|surely|actually|separately|independently)\b/i;
const HEDGE_PREFIX =
  /\b(?:maybe|perhaps|possibly|probably|might|may\s+(?:also\s+)?(?:add|include|have|need|want)|could\s+(?:also\s+)?(?:include|have|need|want)|would\s+be\s+nice|nice\s+to\s+have|optional|optionally|if\s+possible|if\s+budget\s+allows|ideally|considering|thinking\s+about|not\s+sure|unsure|undecided|tbd|to\s+be\s+decided)\b/i;
const POSTFIX_HEDGE =
  /^\s*(?:is|are|would\s+be|will\s+be|could\s+be)?\s*(?:optional|a\s+nice[-\s]to[-\s]have|nice\s+to\s+have|if\s+possible|if\s+budget\s+allows|preferred|desirable)\b/i;
const CREATION_INTENT =
  /\b(?:build|create|design|make|develop|draft|produce|deliver|need|needs|want|wants|require|requires|redesign|refresh|add|deliverables?)\b/i;
const STRONG_CREATION =
  /\b(?:build|create|design|make|develop|draft|produce|deliver|need|needs|want|wants|require|requires|redesign|refresh|add)\b/i;
const POSSESSION = /\b(?:have|has|own|already|provided|supplied|existing)\b/i;

interface ClauseBoundary {
  start: number;
  conjunctionStart: number | null;
}

function findClauseBoundary(input: string, from: number): ClauseBoundary {
  let index = from;

  while (index > 0) {
    const previous = input[index - 1] ?? '';
    if (previous === ',') {
      // A comma can separate items in one negated or hedged list, so keep
      // scanning. A new predicate after the comma still stops the scan.
      return { start: index, conjunctionStart: index - 1 };
    }
    if (HARD_PUNCTUATION_BOUNDARY.test(previous)) {
      return { start: index, conjunctionStart: null };
    }

    const tail = input.slice(Math.max(0, index - 24), index);
    if (CONTRAST_BOUNDARY.test(tail)) {
      return { start: index, conjunctionStart: null };
    }

    const coordinator = tail.match(COORDINATOR_BOUNDARY);
    if (coordinator) {
      return {
        start: index,
        conjunctionStart: index - coordinator[0].length,
      };
    }

    index -= 1;
  }

  return { start: 0, conjunctionStart: null };
}

function stripNegationExceptions(text: string): string {
  return text
    .replace(/\bnot\s+only\b/gi, '')
    .replace(/\b(?:no|not)\s+(?:more|fewer|less)\s+than\b/gi, '')
    .replace(/\b(?:no\s+later|not\s+before|no\s+earlier)\b(?:\s+than)?/gi, '');
}

/**
 * A list can carry its negation at the end: "Login, payments, search, or
 * analytics are not required" excludes every item, not only the last one.
 */
function hasTrailingListNegation(input: string, end: number): boolean {
  const tail = input.slice(end, end + 160);
  const boundary = tail.search(/[.!?;:\n]/);
  const window = boundary === -1 ? tail : tail.slice(0, boundary);
  const match = window.match(POSTFIX_NEGATION_PHRASE);
  if (!match || match.index === undefined) return false;

  const before = window
    .slice(0, match.index)
    .replace(/\b(?:is|are|was|were|will\s+be|should\s+be|must\s+be)\s*$/i, '');
  if (NEW_PREDICATE.test(before)) return false;
  if (/\b(?:the|a|an)\b/i.test(before)) return false;
  return /^[\s,]*(?:(?:and|or|nor)\s+)?[\w\s,'’/-]*$/i.test(before);
}

/** A comma starts a new positive clause rather than continuing a list. */
function startsPositiveClause(input: string, end: number): boolean {
  const tail = input.slice(end, end + 48);
  // A plural predicate can finish the entire coordinated list: "No login,
  // payments or analytics are needed". It does not start a positive clause.
  if (
    /^\s*are\s+(?:required|needed|included|allowed|wanted|necessary|supported|used)\b/i.test(
      tail,
    )
  )
    return false;
  return POSITIVE_CONTINUATION_AFTER.test(tail);
}

/** True when the matched phrase sits inside an explicit exclusion. */
export function isNegated(input: string, start: number, end: number): boolean {
  if (POSTFIX_NEGATION.test(input.slice(end, end + 60))) return true;
  if (hasTrailingListNegation(input, end)) return true;

  let from = start;

  while (from > 0) {
    const boundary = findClauseBoundary(input, from);
    const segment = input.slice(boundary.start, from);
    const cleaned = stripNegationExceptions(segment);

    if (UNCERTAINTY.test(segment)) return false;
    if (NEGATION.test(cleaned)) return true;

    if (boundary.conjunctionStart === null) return false;
    if (NEW_PREDICATE.test(segment)) return false;
    if (DEFINITE_LIST_MARKER.test(segment)) return false;
    if (startsPositiveClause(input, end)) return false;

    from = boundary.conjunctionStart;
  }

  return false;
}

/** True when the matched phrase is presented as optional or undecided. */
export function isHedged(input: string, start: number, end: number): boolean {
  if (
    /^\s*(?:integration\s+)?(?:may|might|could)\s+be\s+(?:added|included|required)\b/i.test(
      input.slice(end, end + 60),
    )
  )
    return true;
  if (POSTFIX_HEDGE.test(input.slice(end, end + 60))) return true;

  let from = start;

  // Hedging can cover a whole list: "Maybe login, payments or SMS" makes every
  // item optional, not just the first one.
  while (from > 0) {
    const boundary = findClauseBoundary(input, from);
    const segment = input.slice(boundary.start, from);
    if (HEDGE_PREFIX.test(segment)) return true;

    if (boundary.conjunctionStart === null) return false;
    if (NEW_PREDICATE.test(segment)) return false;
    if (DEFINITE_LIST_MARKER.test(segment)) return false;
    if (startsPositiveClause(input, end)) return false;

    from = boundary.conjunctionStart;
  }

  return false;
}

function clauseTextAround(input: string, start: number, end: number): string {
  const boundary = findClauseBoundary(input, start);
  let index = end;

  while (index < input.length) {
    const current = input[index] ?? '';
    if (PUNCTUATION_BOUNDARY.test(current)) break;

    const tail = input.slice(index, Math.min(input.length, index + 16));
    if (/^\s*(?:and|but|or|plus)\b/i.test(tail)) break;

    index += 1;
  }

  return input.slice(boundary.start, index);
}

function hasCreationIntent(input: string, start: number, end: number): boolean {
  const context = clauseTextAround(input, start, end);
  if (POSSESSION.test(context) && !STRONG_CREATION.test(context)) return false;
  return CREATION_INTENT.test(context);
}

interface RuleMatch {
  rule: ExtractRule;
  start: number;
  end: number;
  negated: boolean;
  hedged: boolean;
}

function collectMatches(input: string, rules: ExtractRule[]): RuleMatch[] {
  const all: RuleMatch[] = [];

  for (const rule of rules) {
    for (const match of findAll(input, rule.pattern)) {
      if (rule.accepts && !rule.accepts(input, match.start, match.end)) {
        continue;
      }
      all.push({
        rule,
        start: match.start,
        end: match.end,
        negated: isNegated(input, match.start, match.end),
        hedged: isHedged(input, match.start, match.end),
      });
    }
  }

  // Prefer the longest match and skip overlaps within the same category. This
  // keeps "web app" from also producing "app" and "React Native" from "React".
  all.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);

  const accepted: RuleMatch[] = [];
  for (const match of all) {
    const overlapsSameCategory = accepted.some(
      (other) =>
        other.rule.category === match.rule.category &&
        rangesOverlap(other, match),
    );
    if (overlapsSameCategory) continue;
    accepted.push(match);
  }

  return accepted.sort((a, b) => a.start - b.start);
}

export function pageListCount(text: string): number {
  const colon = text.indexOf(':');
  if (colon === -1) return 0;
  return text
    .slice(colon + 1)
    .split(',')
    .map((part) => part.trim())
    .filter(Boolean).length;
}

export function parseNumber(value: string): number | null {
  const digits = value.replace(/,/g, '').match(/\d+(?:\.\d+)?/);
  if (digits) return Number(digits[0]);

  const words: Record<string, number> = {
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
    twenty: 20,
    a: 1,
    an: 1,
  };
  const word = value.toLowerCase().match(new RegExp(`\\b(${NUMBER_WORDS})\\b`));
  return word ? (words[word[1]] ?? null) : null;
}

export interface NumberRange {
  min: number;
  max: number;
}

/** Parse every number in a quote, so "5-10 pages" stays a range. */
export function parseNumberRange(value: string): NumberRange | null {
  const tokens = value.match(/\d[\d,]*(?:\.\d+)?|[a-z]+/giu) ?? [];
  const numbers: number[] = [];

  for (const token of tokens) {
    const parsed = parseNumber(token);
    if (parsed !== null) numbers.push(parsed);
  }

  if (numbers.length === 0) return null;
  return {
    min: Math.min(...numbers),
    max: Math.max(...numbers),
  };
}

function buildRuleItems(input: string): Item[] {
  const matches = collectMatches(input, CONFIRMED_RULES);
  const items: Item[] = [];
  const exclusionRanges = new Set<string>();
  const hedgedRanges = new Set<string>();
  const acceptedArtifactRanges = new Set<string>();

  for (const match of matches) {
    if (match.rule.title === 'Page list') {
      const raw = input.slice(match.start, match.end);
      if (pageListCount(raw) < 2) continue;
    }

    let title = match.rule.title;
    let decisionKey = match.rule.decisionKey;

    if (match.rule === QUANTITY_RULE) {
      const nounMatch = input
        .slice(match.start, match.end)
        .match(
          new RegExp(
            `(?:\\s|-)+(${Object.keys(QUANTITY_NOUNS).join('|')})\\b`,
            'iu',
          ),
        );
      const noun = nounMatch?.[1]?.toLowerCase();
      if (!noun) continue;
      const detail = QUANTITY_NOUNS[noun];
      if (!detail) continue;
      title = detail.title;
      decisionKey = detail.decisionKey;
    }

    const isArtifactDeliverable =
      match.rule.category === 'deliverable' &&
      (title === 'Logo' || title === 'Branding');

    if (isArtifactDeliverable) {
      decisionKey = 'design_branding';
    }

    const needsClause =
      match.rule === RESPONSIBILITY_RULE ||
      match.rule === DONE_RULE ||
      match.rule === DESIGN_RULE ||
      match.negated ||
      match.hedged;
    const quoteStart =
      match.rule.category === 'deliverable'
        ? extendDeliverableStart(input, match.start)
        : match.start;
    let quote = makeQuote(
      input,
      quoteStart,
      match.end,
      120,
      needsClause ? 'clause' : 'phrase',
    );

    if (match.rule === RESPONSIBILITY_RULE) {
      const sentence = input.slice(match.start, quote.end);
      const nextOwner = sentence.search(
        /,\s*(?:the\s+)?(?:developer|designer|client|owner|we|they)\s+(?:will|must|should)\b/i,
      );
      const previousOwner = input.slice(quote.start, match.start);
      if (
        !match.hedged &&
        !match.negated &&
        (nextOwner >= 0 || /,\s*$/u.test(previousOwner))
      ) {
        quote = makeQuote(
          input,
          match.start,
          nextOwner >= 0 ? match.start + nextOwner : quote.end,
        );
      }
      const text = quote.text;
      if (/content|text|copy|photos?|images?|videos?|menu/i.test(text)) {
        decisionKey = 'content_provider';
      } else if (/design|logo|brand|figma|mock|wireframe/i.test(text)) {
        decisionKey = 'design_branding';
      } else if (/\bhost(?:ing|ed)?\b|domain|maintenance|support/i.test(text)) {
        decisionKey = 'hosting_maintenance';
      }
    }

    const rangeKey = `${match.start}|${match.end}`;

    if (match.negated) {
      if (exclusionRanges.has(rangeKey)) continue;
      exclusionRanges.add(rangeKey);
      items.push({
        id: `rule-excluded-${match.start}-${match.end}`,
        label: 'confirmed',
        category: 'constraint',
        title: `${title} excluded`,
        quote,
        reason: `The request rules out ${title}.`,
        source: 'rules',
        origin: 'request',
      });
      continue;
    }

    if (
      isArtifactDeliverable &&
      !hasCreationIntent(input, match.start, match.end)
    ) {
      continue;
    }

    if (match.hedged) {
      if (hedgedRanges.has(rangeKey)) continue;
      hedgedRanges.add(rangeKey);
      items.push({
        id: `rule-hedged-${match.start}-${match.end}`,
        label: 'unclear',
        category: match.rule.category,
        decisionKey,
        title,
        quote,
        reason:
          'The request mentions this only as a possibility, not as a confirmed requirement.',
        source: 'rules',
        origin: 'request',
      });
      continue;
    }

    if (
      match.rule.category === 'date' &&
      isImpossibleCalendarDate(input.slice(match.start, match.end))
    ) {
      items.push({
        id: `rule-invalid-date-${match.start}-${match.end}`,
        label: 'unclear',
        category: 'date',
        decisionKey: 'deadline',
        title: 'Deadline',
        quote,
        reason:
          'This calendar date does not exist. Confirm the intended deadline.',
        suggestedQuestion:
          'What is the correct calendar date for the deadline?',
        source: 'rules',
        origin: 'request',
      });
      continue;
    }

    if (isArtifactDeliverable) {
      acceptedArtifactRanges.add(`${match.start}|${match.end}`);
    }
    if (
      match.rule === DESIGN_RULE &&
      acceptedArtifactRanges.has(`${match.start}|${match.end}`)
    ) {
      continue;
    }

    items.push({
      id: `rule-${match.rule.category}-${match.start}-${match.end}`,
      label: 'confirmed',
      category: match.rule.category,
      decisionKey,
      title,
      quote,
      reason: match.rule.reason,
      source: 'rules',
      origin: 'request',
    });
  }

  const revisionQuantity = items.some(
    (item) =>
      item.label === 'confirmed' &&
      item.decisionKey === 'revisions' &&
      item.category === 'quantity',
  );

  if (!revisionQuantity) {
    for (const match of findAll(input, /\brevisions?\b/giu)) {
      const quote = makeQuote(input, match.start, match.end, 120, 'clause');
      const rangeKey = `${match.start}|${match.end}`;

      if (isNegated(input, match.start, match.end)) {
        if (exclusionRanges.has(rangeKey)) continue;
        exclusionRanges.add(rangeKey);
        items.push({
          id: `rule-excluded-revisions-${match.start}-${match.end}`,
          label: 'confirmed',
          category: 'constraint',
          title: 'Revisions excluded',
          quote,
          reason: 'The request rules out revisions.',
          source: 'rules',
          origin: 'request',
        });
        continue;
      }

      if (isHedged(input, match.start, match.end)) {
        if (hedgedRanges.has(rangeKey)) continue;
        hedgedRanges.add(rangeKey);
        items.push({
          id: `rule-hedged-revisions-${match.start}-${match.end}`,
          label: 'unclear',
          category: 'constraint',
          decisionKey: 'revisions',
          title: 'Revisions',
          quote,
          reason:
            'The request mentions revisions only as a possibility, not as a confirmed requirement.',
          source: 'rules',
          origin: 'request',
        });
        continue;
      }

      items.push({
        id: `rule-revisions-${match.start}-${match.end}`,
        label: 'confirmed',
        category: 'constraint',
        decisionKey: 'revisions',
        title: 'Revisions',
        quote,
        reason: 'The request mentions revisions.',
        source: 'rules',
        origin: 'request',
      });
    }
  }

  return dedupeItems(dedupeDeliverableOverlaps(dedupeDecisionOverlaps(items)));
}

interface VagueMatch {
  term: (typeof VAGUE_TERMS)[number];
  start: number;
  end: number;
  text: string;
}

function buildVagueItems(input: string): Item[] {
  const all: VagueMatch[] = [];

  for (const term of VAGUE_TERMS) {
    for (const match of findAll(input, term.pattern)) {
      all.push({ term, start: match.start, end: match.end, text: match.text });
    }
  }

  all.sort((a, b) => b.end - b.start - (a.end - a.start) || a.start - b.start);

  const accepted: VagueMatch[] = [];
  for (const match of all) {
    const contained = accepted.some(
      (other) =>
        other.term.group === match.term.group &&
        other.start <= match.start &&
        other.end >= match.end,
    );
    if (contained) continue;
    accepted.push(match);
  }

  const items: Item[] = accepted.map((match) => {
    const inner = match.term.quotePattern
      ? findAll(match.text, match.term.quotePattern)[0]
      : undefined;
    const start = inner ? match.start + inner.start : match.start;
    const end = inner ? match.start + inner.end : match.end;
    const text = inner ? inner.text : match.text;
    const quote = makeQuote(input, start, end);
    const category: Category =
      match.term.group === 'budget'
        ? 'budget'
        : match.term.group === 'time'
          ? 'date'
          : match.term.group === 'scope'
            ? 'feature'
            : 'constraint';

    return {
      id: `vague-${match.term.id}-${start}-${end}`,
      label: 'unclear',
      category,
      decisionKey: match.term.linksTo,
      title:
        match.term.group === 'style'
          ? 'Style wording'
          : match.term.group === 'scope'
            ? 'Scope wording'
            : match.term.group === 'time'
              ? 'Timing wording'
              : match.term.group === 'budget'
                ? 'Budget wording'
                : 'Quality wording',
      quote,
      reason: `"${text}" ${match.term.reason}`,
      source: 'rules',
      origin: 'request',
      suggestedQuestion: match.term.question,
      priority: match.term.priority as Priority,
    };
  });

  return dedupeItems(items);
}

function dedupeItems(items: Item[]): Item[] {
  const unique = uniqueBy(
    items,
    (item) =>
      `${item.label}|${item.category}|${item.title}|${item.quote?.text ?? ''}`,
  );
  const ids = new Set<string>();

  return unique.map((item) => {
    let id = item.id;
    let suffix = 2;
    while (ids.has(id)) {
      id = `${item.id}-${suffix}`;
      suffix += 1;
    }
    ids.add(id);
    return id === item.id ? item : { ...item, id };
  });
}

/**
 * A clause such as "I'll provide the logo and brand colours" can satisfy the
 * same decision through a responsibility rule and several constraint rules.
 * Keep the longest quote so the brief shows the clause once.
 */
function dedupeDecisionOverlaps(items: Item[]): Item[] {
  const candidates = items.filter(
    (item) =>
      item.label === 'confirmed' &&
      item.decisionKey !== undefined &&
      item.quote !== null,
  );
  const dropped = new Set<string>();

  for (let left = 0; left < candidates.length; left += 1) {
    const a = candidates[left];
    if (!a?.quote) continue;
    for (let right = left + 1; right < candidates.length; right += 1) {
      const b = candidates[right];
      if (!b?.quote) continue;
      if (a.decisionKey !== b.decisionKey) continue;
      if (!rangesOverlap(a.quote, b.quote)) continue;

      const aLength = a.quote.end - a.quote.start;
      const bLength = b.quote.end - b.quote.start;
      dropped.add(aLength >= bLength ? b.id : a.id);
    }
  }

  return dropped.size === 0
    ? items
    : items.filter((item) => !dropped.has(item.id));
}

/**
 * Extending a deliverable quote with its modifiers can make a shorter
 * deliverable nest inside a longer one, for example "custom e-commerce" inside
 * "custom e-commerce store". Keep the longer quote and drop the nested item.
 */
function dedupeDeliverableOverlaps(items: Item[]): Item[] {
  const deliverables = items.filter(
    (item) =>
      item.label === 'confirmed' &&
      item.category === 'deliverable' &&
      item.quote !== null,
  );
  const dropped = new Set<string>();

  for (let left = 0; left < deliverables.length; left += 1) {
    const a = deliverables[left];
    if (!a?.quote) continue;
    for (let right = left + 1; right < deliverables.length; right += 1) {
      const b = deliverables[right];
      if (!b?.quote) continue;
      if (!rangesOverlap(a.quote, b.quote)) continue;

      const aContainsB =
        a.quote.start <= b.quote.start && a.quote.end >= b.quote.end;
      const bContainsA =
        b.quote.start <= a.quote.start && b.quote.end >= a.quote.end;

      if (aContainsB && !bContainsA) dropped.add(b.id);
      if (bContainsA && !aContainsB) dropped.add(a.id);
    }
  }

  return dropped.size === 0
    ? items
    : items.filter((item) => !dropped.has(item.id));
}

export interface ExtractionResult {
  items: Item[];
}

export interface PolarityMention {
  subject: string;
  polarity: 'positive' | 'negative';
  quote: Quote;
}

const POLARITY_RULES: ExtractRule[] = [
  ...FEATURE_RULES,
  ...PLATFORM_RULES,
  ...DELIVERABLE_RULES.filter(
    (rule) => rule.title === 'Logo' || rule.title === 'Branding',
  ),
];

/**
 * Subject-level positive and negative mentions, used only to detect a request
 * that both asks for something and rules it out. Hedged mentions are ignored
 * because they are not commitments.
 */
export function findPolarityMentions(input: string): PolarityMention[] {
  const matches = collectMatches(input, POLARITY_RULES);
  const seen = new Set<string>();
  const mentions: PolarityMention[] = [];

  for (const match of matches) {
    if (match.hedged) continue;
    const key = `${match.rule.title}|${match.start}|${match.end}`;
    if (seen.has(key)) continue;
    seen.add(key);

    mentions.push({
      subject: match.rule.title,
      polarity: match.negated ? 'negative' : 'positive',
      quote: makeQuote(input, match.start, match.end, 120, 'clause'),
    });
  }

  return mentions;
}

export function extractConfirmedItems(input: string): ExtractionResult {
  return {
    items: buildRuleItems(input).filter((item) => item.label === 'confirmed'),
  };
}

export function extractVagueItems(input: string): Item[] {
  return buildVagueItems(input);
}

/**
 * When a Confirmed match and an Unclear match cover the same text, the more
 * cautious label wins. "Like Shopify" is the main real case: it is a
 * comparison, not a platform choice. The Unclear card keeps its single
 * dictionary reason so the wording stays short and predictable.
 */
function mergeCautiousItems(confirmed: Item[], unclear: Item[]): Item[] {
  const dropped = new Set<string>();

  for (const vague of unclear) {
    if (!vague.quote) continue;
    for (const item of confirmed) {
      if (!item.quote) continue;

      // Only let a vague term replace a shorter, fully-covered claim. A
      // responsibility or feature quote that merely contains a style word such
      // as "modern" must not disappear with it.
      const covers =
        vague.quote.start <= item.quote.start &&
        vague.quote.end >= item.quote.end;
      if (!covers) continue;
      dropped.add(item.id);
    }
  }

  return [...confirmed.filter((item) => !dropped.has(item.id)), ...unclear];
}

export function extractAllItems(input: string): Item[] {
  const relativeDates: Item[] = findAll(
    input,
    /\b(?:before|by|on)\s+next\s+(?:Monday|Tuesday|Wednesday|Thursday|Friday|Saturday|Sunday)\b/giu,
  ).map((match) => ({
    id: 'relative-date-' + match.start,
    label: 'unclear',
    category: 'date',
    decisionKey: 'deadline',
    title: 'Relative deadline',
    quote: makeQuote(input, match.start, match.end),
    reason: 'The calendar date depends on when the client wrote this request.',
    suggestedQuestion: 'Which calendar date should we use for delivery?',
    source: 'rules',
    origin: 'request',
  }));
  return dedupeItems([
    ...relativeDates,
    ...mergeCautiousItems(buildRuleItems(input), extractVagueItems(input)),
  ]);
}
