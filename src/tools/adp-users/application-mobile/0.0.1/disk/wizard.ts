/* What a mobile app brings to the New Project wizard: the technologies of a mobile app, and an app of each, in the
   Mobile area. */
import type { WizardElement, WizardMaking, WizardPart } from '../../../../../core/platform/kind';

const MOBILE = [
  ['reactnative', 'React Native', 'One app for iOS and Android, in TypeScript'],
  ['flutter', 'Flutter', 'One app for iOS and Android, in Dart'],
  ['maui', '.NET MAUI', 'One app for iOS and Android, in C#'],
  ['swift', 'Swift', 'An app for iOS'],
  ['kotlin', 'Kotlin', 'An app for Android'],
] as const;
const screens = ({ item, group }: WizardMaking): WizardElement[] => [
  group('Screens', ['page'], [item('Home', 'page'), item('Sign in', 'page'), item('Settings', 'page')]),
  group('Components', ['component'], [item('Header', 'component'), item('Footer', 'component')]),
  item('Theme', 'theme'),
];

export const wizard = {
  options: MOBILE.map(([id, label, about], at) => ({ question: 'mobile', id, label, about, at })),
  recipes: making =>
    MOBILE.map(([id, label], at) => ({
      id: 'mobile-' + id,
      name: `${label} app`,
      area: 'Mobile',
      sizes: ['mobile', 'platform'],
      needs: [id],
      about: 'A mobile app: its screens, the components they are made of, and its theme.',
      elements: [making.level(`${label} app`, 'mobileapp', ['group', 'page', 'component', 'theme'], screens(making))],
      at: 23 + at,
    })),
} satisfies WizardPart;
