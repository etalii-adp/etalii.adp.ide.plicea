/* The texts of a project as the agent a person set reads and changes them (an experiment beyond etalii.adp spec 115):
   an item whose document is a text and whose tool gives the agent no functions of its own, as a source file or an HTML
   document, and every file beside the items, as the File System view of the Explorer shows them. A change is what a
   person who types in the text makes: one command, which one Undo takes back. The settings files of Plicea itself are
   read and not written, since an item is renamed, moved and drawn on with the functions of the hierarchy. */
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../storage/rules/names-and-paths';
import { Refused } from '../../../storage/backend';
import type { Call } from '../../common/core';
import { join } from '../../../disk/errors';
import type { AgentForm } from '../../../platform/service/agent';
import type { Node } from '../nodes';
import { changeFileForAgent, fileForAgent } from '../stores/content/change-for-agent';
import { documentOf } from '../stores/content';
import type { Opened } from '../stores/opened';
import type { Workspace } from '../stores/shared';
import type { AgentTool } from './function';

/* the most files one listing names, and the most of a text one reading gives */
const MOST_FILES = 300;
const MOST_TEXT = 40000;
/* the most a text the agent writes holds, as the most a text document holds */
const MOST_WRITTEN = 2 * 1024 * 1024;

const ITEM = { type: 'string', description: 'The id of the item, as list_items gives it.' } as const;
const FILE = {
  type: 'string',
  description:
    'The path of a file in the folder of the item, as list_files gives it, such as src/main.ts. Without it, the text is that of the item itself.',
} as const;

type Args = Readonly<Record<string, unknown>>;
const given = (args: Args, name: string): string => (typeof args[name] === 'string' ? args[name].trim() : '');
const isSettings = (path: string): boolean =>
  [SETTINGS_FILE, USER_SETTINGS_FILE].includes(path.slice(path.lastIndexOf('/') + 1));

/** A text with a passage replaced by another: refused where it is not there, or is there more than once and not every
    one is to be replaced. Answers how many were. */
export function replacedIn(
  text: string,
  find: string,
  replace: string,
  every: boolean,
): { text: string; count: number } {
  if (!find) {
    throw new Refused('invalid', '"find" is a text that is not empty.');
  }
  const parts = text.split(find);
  const count = parts.length - 1;
  if (!count) {
    throw new Refused('invalid', 'The text does not have that passage: read it, and give it as it is written.');
  }
  if (count > 1 && !every) {
    throw new Refused(
      'invalid',
      `The text has that passage ${count} times: give more of it, or set "every" to true to replace each.`,
    );
  }
  return { text: parts.join(replace), count };
}

/** The functions that read and change the texts of a project, for the person whose call asked. ownOf says what the
    functions of an item's own tool are, where its tool gives the agent any. */
export function textTools(
  workspace: Workspace,
  opened: Opened,
  nextCall: () => Call,
  ownOf: (node: Node) => AgentForm<unknown> | undefined,
): AgentTool[] {
  const { disk } = opened;
  const labelOf = (node: Node): string => disk.kind(node)?.label ?? (node.found.folder ? 'group' : 'file');

  const nodeOf = async (args: Args): Promise<Node> => {
    const id = given(args, 'item');
    const node = disk.node(id) ?? (await disk.levelsRead(), disk.node(id));
    if (!node) {
      throw new Refused('gone', `No item has the id "${id}". list_items gives the ids.`);
    }
    return node;
  };
  /* the folder of an item, whose files are listed and named from it */
  const folderOf = (node: Node): string => {
    if (!node.found.folder) {
      throw new Refused('invalid', `"${node.found.name}" is one file, and has no files of its own: leave out "file".`);
    }
    return node.path;
  };
  /* git's own files and what a person keeps for themselves alone are not the agent's to read: both may hold a secret */
  const readable = (path: string): string => {
    const parts = path.toLowerCase().split('/');
    if (parts.includes('.git') || parts.at(-1) === USER_SETTINGS_FILE) {
      throw new Refused('invalid', `${path} is not read: it may hold what is a person's own.`);
    }
    return path;
  };
  /* the file a call names: one of the folder of the item, or the document of the item itself */
  const fileOf = async (args: Args): Promise<{ node: Node; path: string; called: string }> => {
    const node = await nodeOf(args);
    const file = given(args, 'file');
    if (file) {
      return { node, path: readable(join(folderOf(node), file)), called: file.slice(file.lastIndexOf('/') + 1) };
    }
    const kind = disk.kind(node);
    const path = documentOf(disk, node);
    if (path === undefined || (kind && kind.storedFiles.length > 1)) {
      throw new Refused(
        'invalid',
        `"${node.found.name}" is a ${labelOf(node)}, kept as a folder: name one of its files with "file"; list_files lists them.`,
      );
    }
    if (kind?.binary) {
      throw new Refused('invalid', `"${node.found.name}" is a ${labelOf(node)}, whose file is no text.`);
    }
    return { node, path, called: node.found.name };
  };
  /* the same file to be written: none a tool writes with functions of its own, and none of Plicea's settings */
  const writable = async (args: Args): Promise<Awaited<ReturnType<typeof fileOf>> & { changed: string[] }> => {
    const file = await fileOf(args);
    if (isSettings(file.path)) {
      throw new Refused(
        'invalid',
        `${file.path} holds what Plicea keeps of the hierarchy, and is not written as text: rename_item, move_item and the canvas_ functions change it.`,
      );
    }
    const of = given(args, 'file') ? (disk.at(file.path) ?? elementKeptIn(file)) : file.node;
    const own = of && ownOf(of);
    if (of && own) {
      const document = `${file.called} is the document of "${of.found.name}", a ${labelOf(of)} (id ${of.id})`;
      throw new Refused(
        'invalid',
        own.functions.some(one => one.meta?.effect.does !== 'reads')
          ? `${document}: change it with the functions that begin with ${own.name}_.`
          : `${document}, which you read and do not change.`,
      );
    }
    return { ...file, changed: [...new Set([of?.id ?? file.node.id, file.node.id])] };
  };
  /* the item kept as a folder whose document a file is, as the graph.adp of a knowledge graph: the item the file is
     named from, or one under it */
  const elementKeptIn = ({ path }: { path: string }): Node | undefined => {
    const folder = disk.at(path.split('/').slice(0, -1).join('/'));
    return folder && documentOf(disk, folder) === path ? folder : undefined;
  };

  const listFiles: AgentTool = {
    name: 'list_files',
    title: 'List the files in a folder',
    effect: { does: 'reads' },
    description:
      'Lists the files and folders in the folder of an item that is kept as one, or of the project itself, as they are on disk, one folder at a time: source files, settings and every other file, whether it is an item or not.',
    parameters: {
      type: 'object',
      properties: {
        item: ITEM,
        folder: {
          type: 'string',
          description: 'A folder in it to list, by its path from the folder of the item, as src/parts.',
        },
      },
      required: ['item'],
    },
    run: async args => {
      const node = await nodeOf(args);
      const under = given(args, 'folder').split('/').filter(Boolean).join('/');
      const at = under ? join(folderOf(node), under) : folderOf(node);
      const entries = await disk.entries(at);
      const lines = entries.slice(0, MOST_FILES).map(entry => {
        const item = disk.at(join(at, entry.name));
        return `- ${under ? `${under}/` : ''}${entry.name}${entry.folder ? '/' : ''}${item ? `, the ${labelOf(item)} "${item.found.name}", id ${item.id}` : ''}`;
      });
      return {
        said: [
          entries.length
            ? `In ${at || 'the folder of the project'}:`
            : `${at || 'The folder of the project'} is empty.`,
          ...lines,
          entries.length > MOST_FILES ? `… and ${entries.length - MOST_FILES} more.` : '',
        ]
          .filter(Boolean)
          .join('\n'),
        step: `Listed the files of ${node.found.name}`,
      };
    },
  };
  const readFile: AgentTool = {
    name: 'read_file',
    title: 'Read a text',
    effect: { does: 'reads' },
    description:
      'Reads the text of a file in the folder of an item, or of an item that is itself one file of text, as it is written. A long text is read in parts, by the line to start from.',
    parameters: {
      type: 'object',
      properties: {
        item: ITEM,
        file: FILE,
        from: {
          type: 'integer',
          minimum: 1,
          description: 'The line to start from, counted from 1; the first where none.',
        },
      },
      required: ['item'],
    },
    run: async args => {
      const { path, called } = await fileOf(args);
      const { text, editable } = await fileForAgent(opened, path);
      const from = typeof args.from === 'number' ? args.from : 1;
      const lines = text.split('\n');
      const rest = lines.slice(from - 1).join('\n');
      const part = rest.slice(0, MOST_TEXT);
      const next = from + part.split('\n').length - 1;
      return {
        said: [
          `${path}${editable ? '' : ', which cannot be changed here'} (${lines.length} lines)${from > 1 ? `, from line ${from}` : ''}:`,
          '',
          part,
          rest.length > MOST_TEXT ? `\n… there is more: read on with "from": ${next}.` : '',
        ].join('\n'),
        step: `Read ${called}`,
      };
    },
  };
  const writeText: AgentTool = {
    name: 'write_text',
    title: 'Write a whole text',
    effect: { does: 'removes' },
    description:
      'Writes the whole text of a file in the folder of an item, or of an item that is one file of text, over what it said: for a new or empty file, or one that is written anew. To change a part, use replace_text. add_file makes a new plain file, and add_item a new item.',
    parameters: {
      type: 'object',
      properties: {
        item: ITEM,
        file: FILE,
        text: { type: 'string', maxLength: MOST_WRITTEN, description: 'The whole text, as the file is to hold it.' },
      },
      required: ['item', 'text'],
    },
    run: async args => {
      const { path, called, changed } = await writable(args);
      const text = typeof args.text === 'string' ? args.text : '';
      const wrote = await changeFileForAgent(workspace, opened, nextCall(), path, `Agent: Write ${called}`, () => text);
      return wrote
        ? { said: `Wrote ${path}: ${text.split('\n').length} lines.`, changed, step: `Wrote ${called}` }
        : { said: `${path} says that already.`, changed: [] };
    },
  };
  const replaceText: AgentTool = {
    name: 'replace_text',
    title: 'Replace a passage of a text',
    effect: { does: 'changes', repeatable: false },
    description:
      'Replaces a passage of the text of a file in the folder of an item, or of an item that is one file of text, by another. The passage is found as it is written, white space included, and has to be there once, unless every one is replaced.',
    parameters: {
      type: 'object',
      properties: {
        item: ITEM,
        file: FILE,
        find: { type: 'string', maxLength: MOST_WRITTEN, description: 'The passage, as read_file gives it.' },
        replace: {
          type: 'string',
          maxLength: MOST_WRITTEN,
          description: 'What goes in its place; without it, the passage is taken away.',
        },
        every: { type: 'boolean', description: 'true replaces every one, where it is there more than once.' },
      },
      required: ['item', 'find'],
    },
    run: async args => {
      const { path, called, changed } = await writable(args);
      const find = typeof args.find === 'string' ? args.find : '';
      const replace = typeof args.replace === 'string' ? args.replace : '';
      let count = 0;
      const label = `Agent: Change ${called}`;
      const wrote = await changeFileForAgent(workspace, opened, nextCall(), path, label, text => {
        const done = replacedIn(text, find, replace, args.every === true);
        count = done.count;
        return done.text;
      });
      return wrote
        ? {
            said: `Replaced ${count === 1 ? 'the passage' : `${count} passages`} in ${path}.`,
            changed,
            step: `Changed ${called}`,
          }
        : { said: `${path} says that already.`, changed: [] };
    },
  };
  return [listFiles, readFile, writeText, replaceText];
}

/** What the agent is told of the texts, beside what Plicea tells it. */
export const TEXTS_ABOUT =
  'Every file of the project can be read as text, and one no tool has its own functions for can be changed as text: source files, HTML and web pages, settings of other programs and plain files. list_files shows the files in the folder of an item; read_file reads one; replace_text changes a part of one, and write_text writes one whole.';
