import type { Category, DecisionKey, Item, Priority } from './types';

export interface DecisionDefinition {
  key: DecisionKey;
  label: string;
  settledBy: Category[];
  question: string;
  priority: Priority;
  /** Shown when the request does not answer this decision. */
  missingText: string;
  /** A custom check for decisions that need more than a bare category. */
  settles: (item: Item) => boolean;
}

const confirmed = (item: Item): boolean => item.label === 'confirmed';
const quoteText = (item: Item): string => item.quote?.text ?? '';

export const BARE_APP_PLATFORM_QUESTION =
  'Should this be a mobile app (iPhone/Android), a web app, or both?';
export const BARE_APP_PLATFORM_MISSING_TEXT =
  'Not stated: whether this is a mobile app, a web app or both.';

export const DECISIONS: DecisionDefinition[] = [
  {
    key: 'pages_screens',
    label: 'Pages and screens',
    settledBy: ['quantity', 'deliverable'],
    question: 'Which pages or screens are needed, and roughly how many?',
    priority: 'high',
    missingText: 'Not stated: which pages or screens are needed.',
    settles: (item) =>
      confirmed(item) &&
      (item.decisionKey === 'pages_screens' ||
        (item.category === 'quantity' &&
          /page|screen|section/i.test(item.title)) ||
        item.title === 'Page list'),
  },
  {
    key: 'features',
    label: 'Features',
    settledBy: ['feature'],
    question: 'What must it do? Please list the must-have features.',
    priority: 'high',
    missingText: 'Not stated: what the product must do.',
    settles: (item) => confirmed(item) && item.category === 'feature',
  },
  {
    key: 'content_provider',
    label: 'Content',
    settledBy: ['responsibility'],
    question: 'Who will provide the text, images and other content?',
    priority: 'medium',
    missingText: 'Not stated: who provides the text, images and other content.',
    settles: (item) =>
      confirmed(item) &&
      (item.decisionKey === 'content_provider' ||
        (item.category === 'responsibility' &&
          /content|text|copy|photos?|images?|videos?|menu/i.test(
            quoteText(item),
          ))),
  },
  {
    key: 'design_branding',
    label: 'Design and branding',
    settledBy: ['constraint'],
    question:
      'Do you have a logo, brand colours or design references, or is design included?',
    priority: 'medium',
    missingText: 'Not stated: logo, brand colours or design references.',
    settles: (item) =>
      confirmed(item) && item.decisionKey === 'design_branding',
  },
  {
    key: 'platform_tech',
    label: 'Platform',
    settledBy: ['platform'],
    question: 'Is there a required platform, framework or hosting environment?',
    priority: 'medium',
    missingText: 'Not stated: the platform or technology to use.',
    settles: (item) => confirmed(item) && item.category === 'platform',
  },
  {
    key: 'deadline',
    label: 'Deadline',
    settledBy: ['date'],
    question: 'What is the exact deadline, and are there milestones?',
    priority: 'high',
    missingText: 'Not stated: a deadline or milestones.',
    settles: (item) => confirmed(item) && item.category === 'date',
  },
  {
    key: 'budget',
    label: 'Budget',
    settledBy: ['budget'],
    question: 'What is the budget or price range?',
    priority: 'high',
    missingText: 'Not stated: a budget or price range.',
    settles: (item) => confirmed(item) && item.category === 'budget',
  },
  {
    key: 'revisions',
    label: 'Revisions',
    settledBy: ['quantity', 'constraint'],
    question: 'How many rounds of revisions are included?',
    priority: 'low',
    missingText: 'Not stated: how many rounds of revisions are included.',
    settles: (item) => confirmed(item) && item.decisionKey === 'revisions',
  },
  {
    key: 'definition_of_done',
    label: 'Definition of done',
    settledBy: ['decision'],
    question:
      'How will we both know the project is finished, and who signs off?',
    priority: 'high',
    missingText:
      'Not stated: how the project is judged finished and who signs off.',
    settles: (item) =>
      confirmed(item) && item.decisionKey === 'definition_of_done',
  },
  {
    key: 'hosting_maintenance',
    label: 'Hosting and maintenance',
    settledBy: ['constraint'],
    question: 'Who handles hosting, the domain and support after launch?',
    priority: 'low',
    missingText:
      'Not stated: who handles hosting, the domain and support after launch.',
    settles: (item) =>
      confirmed(item) && item.decisionKey === 'hosting_maintenance',
  },
];

export const DECISION_BY_KEY: Record<DecisionKey, DecisionDefinition> =
  Object.fromEntries(
    DECISIONS.map((decision) => [decision.key, decision]),
  ) as Record<DecisionKey, DecisionDefinition>;

export const DECISION_ORDER: Record<DecisionKey, number> = Object.fromEntries(
  DECISIONS.map((decision, index) => [decision.key, index]),
) as Record<DecisionKey, number>;

export function settlesDecision(item: Item, key: DecisionKey): boolean {
  return DECISION_BY_KEY[key].settles(item);
}

export const PROJECT_CATEGORIES = [
  'Automatic',
  'Website',
  'Mobile app',
  'Logo design',
  'Graphic design',
  'Video editing',
  'Content writing',
] as const;

export function applicableDecisions(items: Item[], override?: string) {
  const titles = items
    .filter(
      (item) => item.category === 'deliverable' && item.label === 'confirmed',
    )
    .map((item) => item.title);
  const explicit = override ?? items.find((item) => item.projectCategory)?.projectCategory;
  const category =
    explicit ??
    (titles.some((title) => /website|app|store|site/i.test(title))
      ? 'Website'
      : titles.includes('Video')
        ? 'Video editing'
        : titles.includes('Writing')
          ? 'Content writing'
          : titles.includes('Graphic design')
            ? 'Graphic design'
            : titles.includes('Logo')
              ? 'Logo design'
              : 'Website');
  const questions: Record<string, [string, string]> = {
    'Video editing': [
      'Video specifications',
      'Which duration, resolution, footage and audio should the final edit use?',
    ],
    'Content writing': [
      'Editorial requirements',
      'What word count, target audience and tone should the writing use?',
    ],
    'Logo design': [
      'Logo specifications',
      'How many concepts, which colours and which file formats do you need?',
    ],
    'Graphic design': [
      'Design specifications',
      'Which dimensions, colours and delivery formats do you need?',
    ],
  };
  const spec = questions[category];
  if (category === 'Mobile app' || (!explicit && titles.includes('Mobile app')))
    return DECISIONS.map((d) =>
      d.key === 'platform_tech'
        ? {
            ...d,
            question:
              'Which mobile platforms and operating system versions must the app support?',
          }
        : d,
    );
  if (!spec) return DECISIONS;
  return DECISIONS.filter(
    (d) =>
      !['hosting_maintenance', 'platform_tech', 'pages_screens'].includes(
        d.key,
      ),
  ).map((d) =>
    d.key === 'features'
      ? {
          ...d,
          label: spec[0],
          question: spec[1],
          missingText: 'The production specifications need clarification.',
        }
      : d,
  );
}
