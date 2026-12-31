/* What a web application brings to the New Project wizard: the technologies of a web front end, and a web client of
   each, in the Web area. */
import { present } from '../../../../../core/platform/present';
import { texts } from 'folder-texts:./templates';
import type { WizardPart } from '../../../../../core/platform/kind/wizard';

const WEB = [
  ['react', 'React', 'Components in TypeScript'],
  ['angular', 'Angular', 'A full framework in TypeScript'],
  ['vue', 'Vue', 'Components with templates'],
  ['blazor', 'Blazor', 'Components in C#'],
  ['served', 'Server-rendered pages', 'Pages the service renders itself'],
] as const;
/* the files the clients have in common (templates/shared), and where each client has them */
const SHARED = {
  react: { 'styles.css': 'src/', 'tasks.ts': 'src/', 'tasks.test.ts': 'src/' },
  angular: { 'styles.css': 'src/', 'tasks.ts': 'src/app/', 'tasks.test.ts': 'src/app/' },
  vue: { 'styles.css': 'src/', 'tasks.ts': 'src/', 'tasks.test.ts': 'src/' },
  blazor: { 'styles.css': 'Tasks.Web/wwwroot/' },
  served: { 'styles.css': 'public/' },
} as const satisfies Record<(typeof WEB)[number][0], Readonly<Record<string, string>>>;
const whole = (id: keyof typeof SHARED): Record<string, string> => ({
  ...texts,
  ...Object.fromEntries(
    Object.entries(SHARED[id]).map(([file, folder]) => [
      `${id}/${folder}${file}`,
      present(texts[`shared/${file}`], file),
    ]),
  ),
});
const NODE = {
  name: 'Tasks',
  folder: 'tasks-web',
  tools: { '': ['adp/code-nodejs-tests'] },
  ignores: ['node_modules/', 'dist/', '.angular/'],
};
const NET = {
  name: 'Tasks',
  folder: 'Tasks.Web',
  tools: { 'Tasks.Web.Tests': ['adp/code-dotnet-tests-xunit'] },
  ignores: ['bin/', 'obj/', '.vs/', '*.user'],
};

export const wizard = {
  options: WEB.map(([id, label, about], at) => ({ question: 'web', id, label, about, at })),
  recipes: ({ level, template }) =>
    WEB.map(([id, label], at) => ({
      id: 'web-' + id,
      name: `${label} web client`,
      area: 'Web',
      sizes: ['web', 'distributed', 'platform'],
      needs: [id],
      about:
        'A web client that shows the tasks of the service, adds one, finishes one and removes one, with its tests.',
      elements: [
        level(
          `${label} client`,
          'application-web',
          ['structure-group', 'web-page', 'component-web', 'web-theme'],
          [template(whole(id), { from: id, ...(id === 'blazor' ? NET : NODE) })],
        ),
      ],
      at: 18 + at,
    })),
} satisfies WizardPart;
