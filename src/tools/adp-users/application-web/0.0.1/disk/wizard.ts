/* What a web application brings to the New Project wizard: the technologies of a web front end, and a web client of
   each, in the Web area. */
import type { WizardElement, WizardMaking, WizardPart } from '../../../../../core/platform/kind';

const WEB = [
  ['react', 'React', 'Components in TypeScript'],
  ['angular', 'Angular', 'A full framework in TypeScript'],
  ['vue', 'Vue', 'Components with templates'],
  ['blazor', 'Blazor', 'Components in C#'],
  ['served', 'Server-rendered pages', 'Pages the service renders itself'],
] as const;
const client = ({ item, group }: WizardMaking, pages: string): WizardElement[] => [
  group(pages, ['page'], [item('Home', 'page'), item('Sign in', 'page'), item('Settings', 'page')]),
  group('Components', ['component'], [item('Header', 'component'), item('Footer', 'component')]),
  item('Theme', 'theme'),
];

export const wizard = {
  options: WEB.map(([id, label, about], at) => ({ question: 'web', id, label, about, at })),
  recipes: making =>
    WEB.map(([id, label], at) => ({
      id: 'web-' + id,
      name: `${label} web client`,
      area: 'Web',
      sizes: ['web', 'distributed', 'platform'],
      needs: [id],
      about: 'A web client: its pages, the components they are made of, and its theme.',
      elements: [
        making.level(`${label} client`, 'webapp', ['group', 'page', 'component', 'theme'], client(making, 'Pages')),
      ],
      at: 18 + at,
    })),
} satisfies WizardPart;
