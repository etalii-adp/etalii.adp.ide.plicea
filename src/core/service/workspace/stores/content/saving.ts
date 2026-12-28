/* Saves a document of a project, if nobody else changed it in the meantime. */
import * as text from '../../text';
import type { Opened } from '../opened';
import { CONFLICT, type Step } from '../../write';
import { type Node, READ_ONLY, readOnly as fromLink } from '../../nodes';
import { fileAt, fixed, folderAt, lockedBy } from '../content';
import { Refused } from '../../../../storage/backend';
import { readBytes } from '../../../../files';
import { stat } from 'node:fs/promises';
import { bytesOf, isBase64 } from '../../../../platform/base64';
import type { LinkChange, Workspace } from '../shared';
import { rename } from '../../hierarchy/rename';
import type { Call } from '../../../common/core';
import { carryOut } from '../history';
import type { FolderForm } from '../../../../platform/disk';
import { perhaps, present } from '../../../../platform/present';
import { join } from '../../../../disk/errors';
import { SETTINGS_FILE } from '../../../../storage/rules/names-and-paths';
import { readSettings, writeSettings } from '../../../../disk/write-settings';
import type { Settings } from '../../../../platform/adp-file';
import { drop } from '../../../../platform/drop';
import { fieldsOf } from '../../../../platform/fields';

/* What saving a text to a file at a path from the project's root folder, over the version it was read as, comes to:
   the version the file has afterwards, and the step that writes it, which is none where the text is the file as it
   is. Refused with `conflict` where the file is another version by now. Nothing is written here. */
export async function saving(
  opened: Opened,
  path: string,
  base: string,
  written: string,
  byTool = false,
  /* true for a file beside the elements, which its first save makes where it is not there */
  beside = false,
  /* true where what is written is the bytes of the file in base64 (ToolKind.binary) */
  binary = false,
): Promise<{ version: string; step?: Step }> {
  const { disk } = opened;
  await disk.ready();
  const linked = disk.linkAt(path);
  if (linked) {
    throw fromLink(linked);
  }
  const locked = lockedBy(disk, path, byTool);
  if (locked) {
    throw new Refused('disabled', locked.message);
  }
  if (written.includes('\0')) {
    throw new Refused('invalid', 'A text holds no NUL character.');
  }
  let bytes: Uint8Array;
  let unwritten: boolean;
  try {
    const file = await disk.absolute(path);
    bytes = await readBytes(file);
    unwritten = await fixed(file, await stat(file));
  } catch (error) {
    if (error instanceof Refused) {
      throw error;
    }
    /* A file beside the elements that is not there and was read as not there is made by its first save, as the
       registration a tool keeps beside its document (rules.ts, isRegistration); taking the command back takes the
       file away again. A document of an item is never made this way: its item is, by adding it. */
    if (beside && base === '' && (error as NodeJS.ErrnoException).code === 'ENOENT') {
      const made = new TextEncoder().encode(written);
      if (text.tooLarge(made.length, path)) {
        throw new Refused('invalid', `${path} is not saved. ${text.tooLargeSaid(path)}`);
      }
      return { version: text.versionOf(made), step: { do: 'write', path, bytes: made, base: null } };
    }
    throw new Refused('gone', `${path} is no longer there.`);
  }
  if (unwritten) {
    throw new Refused(READ_ONLY, `${path} is read-only on disk. Nothing was written.`);
  }
  const version = text.versionOf(bytes);
  if (version !== base) {
    throw new Refused(CONFLICT, `${path} changed on disk since it was opened here. Nothing was written.`);
  }
  if (binary) {
    if (!written || !isBase64(written)) {
      throw new Refused('invalid', `${path} is not saved: what was written is no file.`);
    }
    const now = bytesOf(written);
    if (now.length > text.LARGEST_BINARY) {
      throw new Refused('invalid', `${path} is not saved. ${text.TOO_LARGE_BINARY}`);
    }
    const next = text.versionOf(now);
    return next === version ? { version } : { version: next, step: { do: 'write', path, bytes: now, base: version } };
  }
  const read = text.read(bytes, path);
  if ('notText' in read) {
    throw new Refused('invalid', `${path} is not saved as text. ${read.notText}`);
  }
  const now = text.saved(bytes, written, path);
  if (text.tooLarge(now.length, path)) {
    throw new Refused('invalid', `${path} is not saved. ${text.tooLargeSaid(path)}`);
  }
  if (Buffer.compare(now, bytes) === 0) {
    return { version };
  }
  return { version: text.versionOf(now), step: { do: 'write', path, bytes: now, base: version } };
}

/* The steps a write of a document brings with it: where a linked item took another name in it, every other document
   that holds its id follows, as the tool that links items says (ide-links, Workspace.follows), in the same command. A
   document that is written in the same command already is left to that write. */
export async function followed(
  workspace: Workspace,
  opened: Opened,
  path: string,
  written: string,
  writing: readonly string[] = [],
): Promise<Step[]> {
  if (!workspace.follows) {
    return [];
  }
  return linkSteps(opened, await workspace.follows(opened, path, written), writing);
}

/** The steps of what linking changes (ide-links): a document's text written over the version it was read as, or an
    element named again as Rename names it. A document that is written in the same command already is left to that
    write. */
export async function linkSteps(
  opened: Opened,
  changes: readonly LinkChange[],
  writing: readonly string[] = [],
): Promise<Step[]> {
  const steps: Step[] = [];
  for (const change of changes) {
    if ('rename' in change) {
      const node = opened.disk.node(change.rename);
      const worked = node ? await rename(opened.disk, node, change.name) : undefined;
      if (worked) {
        steps.push(...worked.steps);
      }
      continue;
    }
    if (writing.includes(change.path)) {
      continue;
    }
    const { step } = await saving(opened, change.path, change.version, change.text, true);
    if (step) {
      steps.push(step);
    }
  }
  return steps;
}

/* Saves the text of a file at a path from the project's root folder, over the version it was read as. Refused with
   `conflict` where the file is another version by now, and nothing is written then. A text that is the file as it
   is writes nothing. */
export async function save(
  workspace: Workspace,
  opened: Opened,
  call: Call,
  path: string,
  base: string,
  written: string,
  byTool = false,
  collaborated = false,
  binary = false,
): Promise<{ version: string }> {
  const { version, step } = await saving(opened, path, base, written, byTool, false, binary);
  if (step) {
    await carryOut(
      workspace,
      opened,
      call,
      `Edit ${path.split('/').pop()}`,
      [step, ...(binary ? [] : await followed(workspace, opened, path, written))],
      /* what a person types is one command with what was typed before it; what a tool writes is a command each time */
      !byTool,
      !collaborated,
    );
  }
  return { version };
}

/* Writes the document of an element kept as the files of its folder: each file its tool's folder form writes of the
   document, and the lines of its .adp the form keeps of it, over the version the document was read as. The steps are
   one command. */
export async function saveFolder(
  workspace: Workspace,
  opened: Opened,
  call: Call,
  node: Node,
  form: FolderForm<unknown>,
  base: string,
  written: string,
): Promise<{ version: string }> {
  const { disk } = opened;
  const kind = present(disk.kind(node), 'disk.kind(node)');
  const before = await folderAt(disk, node, kind, form, true);
  if (before.version !== base) {
    throw new Refused(CONFLICT, `${node.path} changed on disk since it was opened here. Nothing was written.`);
  }
  let document: unknown;
  try {
    document = JSON.parse(written);
  } catch {
    throw new Refused('invalid', `What was written of ${node.found.name} is not its document.`);
  }
  const texts = form.write(node.found.name, document);
  const adpPath = join(node.path, SETTINGS_FILE);
  const adp = await fileAt(disk, adpPath);
  const settings = readSettings(adp.text);
  if ('error' in settings) {
    throw new Refused('invalid', settings.error);
  }
  const kept: Settings = { ...settings.settings };
  const members = fieldsOf(kept);
  for (const [key, value] of Object.entries(form.settings(document))) {
    if (perhaps<unknown>(value) === undefined) {
      drop(members, key);
    } else {
      members[key] = value;
    }
  }
  const steps: Step[] = [];
  for (const name of form.files) {
    const path = join(node.path, name);
    const { step } = await saving(opened, path, (await fileAt(disk, path)).version, texts[name] ?? '', true);
    if (step) {
      steps.push(step);
    }
  }
  const { step } = await saving(opened, adpPath, adp.version, writeSettings(kept), true);
  if (step) {
    steps.push(step);
  }
  if (steps.length) {
    await carryOut(workspace, opened, call, `Edit ${node.found.name}`, steps);
  }
  return { version: (await folderAt(disk, node, kind, form, true)).version };
}
