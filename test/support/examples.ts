/* The examples as projects on disk (examples/), for the tests that read them: the shared tests and those of the tools
   whose documents the examples hold (src/tools/<set>/<tool>/tests/). */
import { present } from '../../src/core/platform/present';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { parse } from 'yaml';
import { catalogue } from '../../src/core/service/catalogue';
import { pictureType } from '../../src/core/storage';
import { readProject, type Part } from '../../src/core/disk/project';
import { ownFiles } from '../../scripts/own-files.mjs';

export const CATALOGUE = catalogue();
export const typeOf = (kind: string): string => kind.replace(/@.*$/, '');
export const TAKEN = CATALOGUE.defaultAccepts.map(name =>
  typeOf(
    present(
      CATALOGUE.kinds.find(kind => kind.name === name),
      'the one asked of CATALOGUE.kinds',
    ).type,
  ),
);
/* what examples/examples.yaml says of them: the folder they are in their repository, and the folder of each */
export const SAID = parse(readFileSync('examples/examples.yaml', 'utf8')) as {
  inRepository: string;
  examples: Array<{ id: string; folder: string; branch: string; repositories?: string[] }>;
};
export const folderOf = (id: string): string =>
  present(
    SAID.examples.find(one => one.id === id),
    'SAID.examples.find(one => one.id === id)',
  ).folder;
export const [
  OPENS,
  KNOWLEDGE,
  FIELD_SERVICE,
  ORCHESTRAL,
  AI_WAVE,
  AI_ACT,
  ONE_OCEAN,
  FUTURE_GENERATIONS,
  LITTER,
  SHARED_WHEELS,
  STILL_STUCK,
  EVERYONE_IS_RIGHT,
  ONE_SUBSTATION,
  RED_CURTAIN,
  DO_NOT_TOUCH,
  ONE_WALL,
  BUSY,
  MISSING_TOOL,
  LOOK_AGAIN,
  REPAIR_CAFE,
  TURN_DOWN,
  WHERE_WAS_IT,
  NOT_THE_PHONE,
  FOUR_YEARS,
  WHO_LIGHTS,
  PARTNER,
  BEST_YEAR,
  LAUGH,
  ONE_BOX,
  WALLS,
  WHY_LATE,
  NEW_YEAR,
  STILL_CODE,
  STILL_MEAT,
  WHO_IS_MIA,
  I_EARNED_THIS_FACE,
] = [
  folderOf('atlas'),
  folderOf('knowledge'),
  folderOf('field-service'),
  folderOf('orchestral'),
  folderOf('ai-wave'),
  folderOf('ai-act'),
  folderOf('one-ocean'),
  folderOf('future-generations'),
  folderOf('litter-in-deventer'),
  folderOf('shared-wheels'),
  folderOf('still-stuck'),
  folderOf('everyone-is-right'),
  folderOf('one-substation'),
  folderOf('the-red-curtain'),
  folderOf('do-not-touch'),
  folderOf('just-one-wall'),
  folderOf('busy-doing-nothing'),
  folderOf('the-missing-tool'),
  folderOf('look-again'),
  folderOf('repair-cafe'),
  folderOf('turn-it-down'),
  folderOf('where-was-it'),
  folderOf('not-the-phone'),
  folderOf('four-years-left'),
  folderOf('who-lights-the-fuse'),
  folderOf('partner-or-parasite'),
  folderOf('best-year-ever'),
  folderOf('laugh-then-think'),
  folderOf('one-small-box'),
  folderOf('walls-that-talk'),
  folderOf('why-so-late'),
  folderOf('which-new-year'),
  folderOf('can-we-still-code'),
  folderOf('why-still-meat'),
  folderOf('who-is-mia'),
  folderOf('i-earned-this-face'),
];
/* the folders of the examples that are Atlas Platform's applications: a copy of it has each as its own repository */
export const APPLICATIONS = present(
  present(
    SAID.examples.find(one => one.id === 'atlas'),
    'the one asked of SAID.examples',
  ).repositories,
  'its repositories',
);
/* the text of every file of an example by its path from the folder of the examples: the files the repository has or
   would take, without the PDF files, the data folder of the administration, what says how the examples are kept and
   what is said around them (source/). A picture is the base64 of its bytes, as its document is, and so is any other
   file that is no text, as a 3D model (.glb) and the buffer of one (.bin) */
export const examples: Record<string, string> = Object.fromEntries(
  (await ownFiles('examples'))
    .filter(
      path =>
        path.includes('/') &&
        !path.startsWith('administration/') &&
        !path.startsWith('source/') &&
        !path.endsWith('.pdf'),
    )
    .map(path => {
      const bytes = readFileSync('examples/' + path);
      return [
        path,
        pictureType(bytes) || bytes.includes(0)
          ? bytes.toString('base64')
          : bytes.toString('utf8').replace(/\r\n/g, '\n'),
      ];
    }),
);

/* the files of one folder of the examples, by their path from that folder */
export const under = (folder: string): Map<string, string> =>
  new Map(
    Object.entries(examples)
      .filter(([path]) => path.startsWith(folder + '/'))
      .map(([path, text]) => [path.slice(folder.length + 1), text]),
  );
/* every folder of the examples that is the root of a project: it has the files a project's root has */
export const ROOTS = Object.keys(examples)
  .filter(path => path.endsWith('/.gitattributes'))
  .map(path => path.slice(0, -'/.gitattributes'.length));
export const read = (folder: string): Part => {
  const project = readProject(under(folder), CATALOGUE.kinds, TAKEN);
  assert.deepEqual(project.errors, [], `examples/${folder}`);
  return present(project.root, 'project.root');
};
export const everyPart = (part: Part, each: (part: Part) => void): void => {
  each(part);
  part.folder?.parts.forEach(child => {
    everyPart(child, each);
  });
};
