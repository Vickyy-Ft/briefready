import { makeQuote, findAll, rangesOverlap, uniqueBy } from './text';
import type { Category, DecisionKey, Item, Priority } from './types';
import { VAGUE_TERMS } from './vagueTerms';

interface ExtractRule {
  category: Category;
  title: string;
  pattern: RegExp;
  reason: string;
  decisionKey?: DecisionKey;
}

const DELIVERABLE_RULES: ExtractRule[] = [
  ['web app', 'Web app', /\bweb\s?app\b/iu],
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

const FEATURE_RULES: ExtractRule[] = [
  ['Login', /\blog(?:\s|-)?in\b/iu],
  ['Sign-up', /\bsign(?:\s|-)?up\b/iu],
  ['Authentication', /\bauthentication\b/iu],
  ['User accounts', /\buser\s+accounts?\b/iu],
  ['Payments', /\bpayments?\b/iu],
  ['Checkout', /\bcheckout\b/iu],
  ['Stripe', /\bstripe\b/iu],
  ['Razorpay', /\brazorpay\b/iu],
  ['PayPal', /\bpaypal\b/iu],
  ['Contact form', /\bcontact\s+form\b/iu],
  ['Search', /\bsearch\b/iu],
  ['Booking', /\bbookings?\b/iu],
  ['Appointments', /\bappointments?\b/iu],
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

const NUMBER_WORDS =
  'one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fourteen|fifteen|sixteen|seventeen|eighteen|nineteen|twenty';

const NUMBER = `(?:\\d+|${NUMBER_WORDS})`;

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
    pattern:
      /\b\d{1,2}\s+(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\b/giu,
    reason: 'The request gives this date.',
    decisionKey: 'deadline',
  },
  {
    category: 'date',
    title: 'Deadline',
    pattern:
      /\b(?:Jan(?:uary)?|Feb(?:ruary)?|Mar(?:ch)?|Apr(?:il)?|May|Jun(?:e)?|Jul(?:y)?|Aug(?:ust)?|Sep(?:t(?:ember)?)?|Oct(?:ober)?|Nov(?:ember)?|Dec(?:ember)?)\s+\d{1,2}(?:,\s*\d{4})?\b/giu,
    reason: 'The request gives this date.',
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
      `\\b(?:in|within)\\s+${NUMBER}\\s+(?:days?|weeks?|months?)\\b`,
      'giu',
    ),
    reason: 'The request gives this duration.',
    decisionKey: 'deadline',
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

const QUANTITY_RULE: ExtractRule = {
  category: 'quantity',
  title: 'Quantity',
  pattern: new RegExp(
    `\\b(${NUMBER})[\\s-]+(${Object.keys(QUANTITY_NOUNS).join('|')})\\b`,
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

const BUDGET_RULES: ExtractRule[] = [
  {
    category: 'budget',
    title: 'Budget',
    pattern: /(?:₹|Rs\.?|INR|USD|EUR|GBP|\$|€|£)\s?\d[\d,]*(?:\.\d+)?/giu,
    reason: 'The request gives a budget figure.',
    decisionKey: 'budget',
  },
  {
    category: 'budget',
    title: 'Budget',
    pattern: /\b\d[\d,]*(?:\.\d+)?\s?(?:₹|Rs\.?|INR|USD|EUR|GBP|\$|€|£)\b/giu,
    reason: 'The request gives a budget figure.',
    decisionKey: 'budget',
  },
  {
    category: 'budget',
    title: 'Budget',
    pattern:
      /\bbudget\b\s*(?:of|is|was|:)?\s*(?:₹|Rs\.?|INR|USD|EUR|GBP|\$|€|£)?\s?\d[\d,]*(?:\.\d+)?/giu,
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
    /\b(?:I|we|you|client|they|customer|owner)\s*(?:'ll|’ll|will|can|shall|should|must|is going to|are going to)\s+(?:provide|send|supply|share|write|handle|manage|host|pay|approve|review)\b/giu,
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

interface RuleMatch {
  rule: ExtractRule;
  start: number;
  end: number;
}

function collectMatches(input: string, rules: ExtractRule[]): RuleMatch[] {
  const all: RuleMatch[] = [];

  for (const rule of rules) {
    for (const match of findAll(input, rule.pattern)) {
      all.push({ rule, start: match.start, end: match.end });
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
  const digits = value.match(/\d+/);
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
  };
  const word = value.toLowerCase().match(new RegExp(`\\b(${NUMBER_WORDS})\\b`));
  return word ? (words[word[1]] ?? null) : null;
}

function buildConfirmedItems(input: string): Item[] {
  const matches = collectMatches(input, CONFIRMED_RULES);
  const items: Item[] = [];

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

    const needsClause =
      match.rule === RESPONSIBILITY_RULE || match.rule === DONE_RULE;
    const quote = makeQuote(
      input,
      match.start,
      match.end,
      120,
      needsClause ? 'clause' : 'phrase',
    );

    if (match.rule === RESPONSIBILITY_RULE) {
      const text = quote.text;
      if (/content|text|copy|photos?|images?|videos?|menu/i.test(text)) {
        decisionKey = 'content_provider';
      } else if (/design|logo|brand|figma|mock|wireframe/i.test(text)) {
        decisionKey = 'design_branding';
      } else if (/\bhost(?:ing|ed)?\b|domain|maintenance|support/i.test(text)) {
        decisionKey = 'hosting_maintenance';
      }
    }

    const reason =
      match.rule === DONE_RULE ? match.rule.reason : match.rule.reason;

    items.push({
      id: `rule-${match.rule.category}-${match.start}-${match.end}`,
      label: 'confirmed',
      category: match.rule.category,
      decisionKey,
      title,
      quote,
      reason,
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

  return dedupeItems(items);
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
    const quote = makeQuote(input, match.start, match.end);
    const category: Category =
      match.term.group === 'budget'
        ? 'budget'
        : match.term.group === 'time'
          ? 'date'
          : match.term.group === 'scope'
            ? 'feature'
            : 'constraint';

    return {
      id: `vague-${match.term.id}-${match.start}-${match.end}`,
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
      reason: `The request uses the vague term "${match.text}". ${match.term.reason}`,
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

export interface ExtractionResult {
  items: Item[];
}

export function extractConfirmedItems(input: string): ExtractionResult {
  return { items: buildConfirmedItems(input) };
}

export function extractVagueItems(input: string): Item[] {
  return buildVagueItems(input);
}

/**
 * When a Confirmed match and an Unclear match cover the same text, the more
 * cautious label wins and the reasons are merged. "Like Shopify" is the main
 * real case: it is a comparison, not a platform choice.
 */
function mergeCautiousItems(confirmed: Item[], unclear: Item[]): Item[] {
  const dropped = new Set<string>();
  const extraReasons = new Map<string, string[]>();

  for (const vague of unclear) {
    if (!vague.quote) continue;
    for (const item of confirmed) {
      if (!item.quote) continue;
      if (!rangesOverlap(item.quote, vague.quote)) continue;
      dropped.add(item.id);
      const reasons = extraReasons.get(vague.id) ?? [];
      if (!reasons.includes(item.reason)) reasons.push(item.reason);
      extraReasons.set(vague.id, reasons);
    }
  }

  return [
    ...confirmed.filter((item) => !dropped.has(item.id)),
    ...unclear.map((item) => {
      const reasons = extraReasons.get(item.id);
      if (!reasons || reasons.length === 0) return item;
      return { ...item, reason: `${item.reason} ${reasons.join(' ')}`.trim() };
    }),
  ];
}

export function extractAllItems(input: string): Item[] {
  return dedupeItems(
    mergeCautiousItems(
      extractConfirmedItems(input).items,
      extractVagueItems(input),
    ),
  );
}
