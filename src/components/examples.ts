import type { SourceInput } from '../engine';

export const EXAMPLE_REQUEST = 'Build a modern website quickly';

export interface ExampleRequest {
  id: string;
  label: string;
  request?: string;
  sources?: SourceInput[];
}

export const EXAMPLE_SOURCES: SourceInput[] = [
  {
    id: 'source-email',
    label: 'Client email',
    kind: 'email',
    text: 'Build a 5-page website for our bakery. Budget is ₹80,000. Launch by 15 March. Use WordPress. Accept UPI and cards.',
  },
  {
    id: 'source-call',
    label: 'Discovery call',
    kind: 'call',
    text: 'Client wants an 8-page site. Budget is ₹1,20,000. Launch by 15 April. They prefer Shopify. No online payments.',
  },
];

export const EXAMPLES: ExampleRequest[] = [
  {
    id: 'vague-website',
    label: 'Vague website',
    request: EXAMPLE_REQUEST,
  },
  {
    id: 'bakery-store',
    label: 'Bakery store',
    request:
      'We need an online store for our bakery. It should have around 20 products, accept UPI and cards, and be ready before Diwali. We have photos but no logo.',
  },
  {
    id: 'fitness-app',
    label: 'Fitness app',
    request:
      'Create a mobile app for booking fitness classes. Users need accounts, trainers need schedules, and we want a dashboard. Budget is 5,00,000 and launch is in March.',
  },
  {
    id: 'conflicting-sources',
    label: 'Conflicting sources',
    sources: EXAMPLE_SOURCES,
  },
  {
    id: 'detailed-brief',
    label: 'Detailed brief',
    request:
      'Build a 5-page website for our bakery in Mumbai. It must accept online orders and payments. Budget is 80,000 rupees. Launch by 15 March. We will provide all text and photos. We have a logo and brand colours. Use WordPress. Include two rounds of revisions. We will handle hosting and maintenance after launch. Our director signs off the final delivery.',
  },
];
