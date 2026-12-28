/* What makes the code of a tool: starting it, copying that of another tool, and a new version, each one step of Undo. */
import { stated } from '../../../../../../core/platform/fields';
import type { ToolCall } from '../../../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { type BuilderDocument, codeFolder, shortOf } from '../../document';
import { type Changed, changedSaid } from '../../format/answers';
import { isVersion } from '../../format/findings';
import { type Placed, renamed } from '../../format/renamed';
import { startFiles } from '../../format/scaffold';
import { writtenFiles } from '../../format/statement';
import { nextOf } from '../../format/versions';
import type { Copied, KnownTool, Texts } from '../../format/work';
import { adptText, ask, builtBeside, filesIn, knownTools, type Work, workOf, write } from './code';

const hasCode = (texts: Texts): boolean => Object.keys(texts).length > 0;
/* a folder of code is never written over: what a person or an agent wrote there is theirs */
async function empty(host: ToolServiceHost, folder: string): Promise<void> {
  if (hasCode((await filesIn(host, folder)).texts)) {
    throw new Error(`There is code in ${folder} already. Go on with it, or say another version.`);
  }
}
const folderWith = ({ base }: Work, doc: BuilderDocument): string => (base ? `${base}/` : '') + codeFolder(doc);
const kindNames = (tools: readonly KnownTool[]): Map<string, string> =>
  new Map(tools.flatMap(one => (one.kind ? [[`adp/${one.tool}`, one.kind] as const] : [])));

export const start_code: ToolCall<{ fill?: boolean }, Changed> = {
  title: 'Start the code of the tool',
  arguments: {
    type: 'object',
    properties: {
      fill: {
        type: 'boolean',
        description:
          'true to add only the files that are missing to code that is there; nothing that is there is changed.',
      },
    },
  },
  run: async ({ fill = false }, host) => {
    const work = await workOf(host);
    if (!fill) {
      await empty(host, work.folder);
    }
    const { texts } = await filesIn(host, work.folder);
    const start = Object.entries(startFiles(work.doc, kindNames(await knownTools(host)))).filter(
      ([path]) => texts[path] === undefined,
    );
    await write(host, 'Start the Code of the Tool', work.folder, Object.fromEntries(start));
    return {
      folder: work.folder,
      files: start.map(([path]) => path),
      notes: [
        'It is a whole tool that works: check it with tool_builder_check, and then change it into what the tool is for.',
      ],
    };
  },
  agent: {
    description:
      'Writes the code the tool starts with, by what the .adpt file says it is and what it is applied to: a whole tool that checks, with its document, page, Toolbox and Properties, undo, sharing, checks, functions of the agent, tests, an example and documentation. Set the details in the .adpt file first. Then change it into what the tool is for with tool_builder_write_files, which makes new files too, and tool_builder_change_file.',
    meta: { title: 'Start the code of the tool', effect: { does: 'adds', repeatable: true }, examples: [{}] },
    said: changedSaid,
  },
};

const placeIn = (tools: readonly KnownTool[], doc: BuilderDocument): Placed => {
  const there = tools.find(one => one.tool === doc.tool)?.folder;
  const set = there ? there.slice(0, there.lastIndexOf('/')) : `src/tools/external/${doc.tool}`;
  return { tool: doc.tool, version: doc.version, short: shortOf(doc), folder: `${set}/${doc.version}` };
};
const mentioned = (mentions: readonly string[], tool: string): string[] =>
  mentions.length
    ? [
        `These lines still name ${tool}; read each and change it where the new tool is meant:\n${mentions.map(one => `- ${one}`).join('\n')}`,
      ]
    : [];

interface Source {
  readonly doc: BuilderDocument;
  readonly files: Texts;
  readonly missed: readonly string[];
  readonly placed: Placed;
  readonly own: boolean;
}
/* the tool that is copied: one Plicea comes with, or one that is built in the project */
async function sourceOf(host: ToolServiceHost, work: Work, tool: string): Promise<Source> {
  const tools = await knownTools(host);
  const there = tools.find(one => one.tool === tool);
  if (there) {
    const { doc, files, missed } = await ask<Copied>(host, { do: 'copy', tool });
    return {
      doc,
      files,
      missed,
      own: false,
      placed: { tool, version: there.version, short: shortOf(doc), folder: there.folder },
    };
  }
  const beside = await builtBeside(host, work, tool);
  if (!beside) {
    throw new Error(
      `Neither Plicea nor this project has a tool ${tool}. tool_builder_list_tools says which Plicea comes with.`,
    );
  }
  /* what it says of itself is in an .adpt file of its own; this one keeps what it says */
  const doc = { ...work.doc, tool, version: beside.version, short: tool.replace(/[^a-z0-9]/g, '') };
  const { texts } = await filesIn(host, beside.folder);
  return { doc, files: texts, missed: [], own: true, placed: placeIn(tools, doc) };
}

export const copy_tool: ToolCall<{ tool: string; as: 'derived' | 'version'; version?: string }, Changed> = {
  title: 'Copy the code of another tool',
  arguments: {
    type: 'object',
    properties: {
      tool: { type: 'string', description: 'The id of the tool that is copied, as tool_builder_list_tools gives it.' },
      as: {
        type: 'string',
        enum: ['derived', 'version'],
        description:
          'derived: a tool of its own, which keeps the name and the id the .adpt file has. version: a new version of that same tool, which runs in its place once it is loaded.',
      },
      version: {
        type: 'string',
        description: 'The version it gets, as 0.0.2; for a new version one more than it has where it is left out.',
      },
    },
    required: ['tool', 'as'],
  },
  run: async ({ tool, as, version }, host) => {
    const work = await workOf(host);
    const source = await sourceOf(host, work, tool);
    if (as === 'derived' && tool === work.doc.tool) {
      throw new Error(
        `The .adpt file has the id ${tool} itself: give it one of its own first, or copy it as a version.`,
      );
    }
    if (version !== undefined && !isVersion(version)) {
      throw new Error(`"${version}" is no version, as 0.0.2.`);
    }
    const { name, tool: id, about, keywords, applies } = work.doc;
    const from = { tool, version: source.placed.version };
    const theirs = { ...source.doc, from };
    /* a tool of its own answers to its own files: two tools of one ending would both be asked for each */
    const ending = theirs.applies.file && !theirs.applies.file.endsWith('.adp') ? applies.file : theirs.applies.file;
    const doc: BuilderDocument =
      as === 'version'
        ? { ...theirs, version: version ?? nextOf(source.placed.version) }
        : stated({
            ...theirs,
            name,
            tool: id,
            version: version ?? work.doc.version,
            about: about || theirs.about,
            keywords: keywords.length ? keywords : theirs.keywords,
            short: undefined,
            at: undefined,
            applies: stated({
              ...theirs.applies,
              ...(theirs.applies.to === 'file' && ending ? { file: ending, also: undefined } : {}),
            }),
          });
    const folder = folderWith(work, doc);
    await empty(host, folder);
    const { files, mentions } = renamed(source.files, source.placed, placeIn(await knownTools(host), doc));
    const all = { ...files, ...writtenFiles(doc) };
    await write(host, `Copy ${tool}`, folder, all, { [work.address]: adptText(work, doc) });
    return {
      folder,
      files: Object.keys(all),
      notes: [
        as === 'version'
          ? `The .adpt file is that of version ${doc.version} of ${tool} now.`
          : `The .adpt file says that it was made of ${tool} ${from.version}, and has what that tool says of itself, with its own name and id.`,
        ...(source.missed.length
          ? [`This of its tool.ts could not be read, and is left out:\n${source.missed.join('\n')}`]
          : []),
        ...mentioned(mentions, tool),
        ...(source.own
          ? []
          : ['Its tests and its pictures are not among the sources Plicea carries: write tests for what you change.']),
      ],
    };
  },
  agent: {
    description:
      'Copies the whole code of a tool Plicea comes with, or of another one built in the project, as the start of this one: as a tool of its own derived from it, or as a new version of it. What it says of itself goes in the .adpt file, and its imports and its type are changed to where it is now. Refused where there is code already.',
    meta: {
      title: 'Copy the code of another tool',
      effect: { does: 'adds' },
      examples: [
        { tool: 'knowledge-timeline', as: 'derived' },
        { tool: 'knowledge-timeline', as: 'version', version: '0.0.2' },
      ],
    },
    said: changedSaid,
  },
};

export const new_version: ToolCall<{ version?: string }, Changed> = {
  title: 'Make a new version of the tool',
  arguments: {
    type: 'object',
    properties: {
      version: {
        type: 'string',
        description: 'The version it gets, as 0.1.0; one more than it has where it is left out.',
      },
    },
  },
  run: async ({ version }, host) => {
    const work = await workOf(host);
    const { doc } = work;
    const now = { ...doc, version: version ?? nextOf(doc.version) };
    if (!isVersion(now.version)) {
      throw new Error(`"${now.version}" is no version, as 0.1.0.`);
    }
    const { texts, others } = await filesIn(host, work.folder);
    if (!hasCode(texts)) {
      throw new Error(`There is no code yet in ${work.folder}, so there is nothing to make a new version of.`);
    }
    const folder = folderWith(work, now);
    await empty(host, folder);
    const tools = await knownTools(host);
    const { files } = renamed(texts, placeIn(tools, doc), placeIn(tools, now));
    const all = { ...files, ...writtenFiles(now) };
    await write(host, `Make Version ${now.version}`, folder, all, { [work.address]: adptText(work, now) });
    return {
      folder,
      files: Object.keys(all),
      notes: [
        `Version ${doc.version} stays as it is in ${work.folder}, and the .adpt file is that of ${now.version} now.`,
        ...(others.length ? [`These are no texts and were not copied: ${others.join(', ')}.`] : []),
      ],
    };
  },
  agent: {
    description:
      'Makes a new version of the tool beside the one there is: copies its code to the folder of the new version, and has the .adpt file be about that one. The version it was stays as it is.',
    meta: { title: 'Make a new version of the tool', effect: { does: 'adds' }, examples: [{ version: '0.1.0' }] },
    said: changedSaid,
  },
};
