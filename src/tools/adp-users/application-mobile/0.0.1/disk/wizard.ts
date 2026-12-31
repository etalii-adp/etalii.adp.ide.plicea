/* What a mobile app brings to the New Project wizard: the technologies of a mobile app, and an app of each, in the
   Mobile area. */
import type { WizardTemplate } from '../../../../../core/platform/kind';
import { texts } from 'folder-texts:./templates';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

const MOBILE = [
  ['reactnative', 'React Native', 'One app for iOS and Android, in TypeScript'],
  ['flutter', 'Flutter', 'One app for iOS and Android, in Dart'],
  ['maui', '.NET MAUI', 'One app for iOS and Android, in C#'],
  ['swift', 'Swift', 'An app for iOS'],
  ['kotlin', 'Kotlin', 'An app for Android'],
] as const;
/* what each is made in, for the tools of its projects */
const PROJECTS = {
  reactnative: {
    name: 'Tasks',
    folder: 'tasks-app',
    tools: { '': ['adp/code-nodejs-tests'] },
    ignores: ['node_modules/', '.expo/', 'dist/', '.env.local'],
  },
  flutter: {
    name: 'Tasks',
    folder: 'tasks_app',
    ignores: ['.dart_tool/', 'build/', '.idea/', '.flutter-plugins-dependencies'],
  },
  maui: {
    name: 'Tasks',
    folder: 'Tasks.Mobile',
    tools: { 'Tasks.Mobile.Tests': ['adp/code-dotnet-tests-xunit'] },
    ignores: ['bin/', 'obj/', '.vs/', '*.user'],
  },
  swift: { name: 'Tasks', folder: 'tasks-ios', ignores: ['.build/', '.swiftpm/', 'xcuserdata/'] },
  kotlin: {
    name: 'Tasks',
    folder: 'tasks-android',
    ignores: ['.gradle/', '.kotlin/', '.idea/', 'build/', 'local.properties'],
  },
} as const satisfies Record<(typeof MOBILE)[number][0], Omit<WizardTemplate, 'from'>>;

export const wizard = {
  options: MOBILE.map(([id, label, about], at) => ({ question: 'mobile', id, label, about, at })),
  recipes: ({ level, template }) =>
    MOBILE.map(([id, label], at) => ({
      id: 'mobile-' + id,
      name: `${label} app`,
      area: 'Mobile',
      sizes: ['mobile', 'platform'],
      needs: [id],
      about:
        'A mobile app that shows the tasks of the service, adds one, finishes one and removes one, with its tests.',
      elements: [
        level(
          `${label} app`,
          'application-mobile',
          ['structure-group', 'web-page', 'component-web', 'web-theme'],
          [template(texts, { from: id, ...PROJECTS[id] })],
        ),
      ],
      at: 23 + at,
    })),
} satisfies WizardPart;
