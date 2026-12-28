/* The documents and files of a project as the agent reads and changes them. */
import type { Opened } from '../opened';
import { type Node, READ_ONLY } from '../../nodes';
import { nodeOf } from '../node-of';
import { writtenTo } from './serve-content';
import { fileAt } from '../content';
import { Refused } from '../../../../storage/backend';
import type { DiskProject } from '../../project';
import type { Workspace } from '../shared';
import type { Call } from '../../../calls/core';
import { carryOut, inTurn } from '../history';
import { join } from '../../../../disk/errors';
import type { Step } from '../../files/write';
import { followed, saving } from './saving';
import { statIfThere } from '../../../../files';

/** The document of an item as its tool reads it, for the agent a person set: its text, the version it was read as,
    and whether its tool writes it. */
export async function documentForAgent(
  opened: Opened,
  itemId: string,
): Promise<{ node: Node; text: string; version: string; editable: boolean }> {
  const { disk } = opened;
  const node = await nodeOf(disk, itemId);
  const { path, binary } = writtenTo(disk, node);
  const file = await fileAt(disk, path, binary);
  if (file.notText) {
    throw new Refused('invalid', `${node.found.name} is not opened. ${file.notText}`);
  }
  return { node, text: file.text, version: file.version, editable: file.editable && !file.readOnly };
}

/* the file a tool keeps beside a document, as it is; none where it is not there */
async function besideNow(disk: DiskProject, path: string): Promise<{ text: string; version: string } | undefined> {
  if (!(await statIfThere(await disk.absolute(path)))) {
    return undefined;
  }
  const file = await fileAt(disk, path);
  if (file.notText) {
    throw new Refused('invalid', `${path} is not read. ${file.notText}`);
  }
  return file;
}

/** Changes the document of an item for the agent a person set, as its tool writes it: worked out from the file as it
    is when its turn comes, and written as one command of the person who asked, under a label of its own, so that
    Undo takes it back and every window that shows it follows. A change that leaves the text as it was writes
    nothing. A tool that keeps a file beside the document names it by the name of the document's: change is given its
    text, none where it is not there, and what it answers for it is written in the same command. Answers what change
    answered. */
export function changeForAgent<T>(
  workspace: Workspace,
  opened: Opened,
  call: Call,
  itemId: string,
  change: (
    text: string,
    file: string,
    beside?: string,
  ) => { text?: string | undefined; beside?: string | undefined; label?: string | undefined; answer: T },
  besideOf?: (file: string) => string,
): Promise<T> {
  return inTurn(opened, async () => {
    const { node, text: was, version, editable } = await documentForAgent(opened, itemId);
    if (!editable) {
      throw new Refused(READ_ONLY, `${node.found.name} cannot be changed here.`);
    }
    const { path, binary } = writtenTo(opened.disk, node);
    const [folder, name] = [path.split('/').slice(0, -1).join('/'), path.slice(path.lastIndexOf('/') + 1)];
    const other = besideOf && join(folder, besideOf(name));
    const beside = other === undefined ? undefined : await besideNow(opened.disk, other);
    const changed = change(was, name, beside?.text);
    const steps: Step[] = [];
    if (changed.text !== undefined && changed.text !== was) {
      const { step } = await saving(opened, path, version, changed.text, true, false, binary);
      steps.push(...(step ? [step, ...(binary ? [] : await followed(workspace, opened, path, changed.text))] : []));
    }
    if (other !== undefined && changed.beside !== undefined && changed.beside !== beside?.text) {
      const { step } = await saving(opened, other, beside?.version ?? '', changed.beside, false, true);
      steps.push(...(step ? [step] : []));
    }
    if (steps.length) {
      await carryOut(workspace, opened, call, changed.label ?? `Edit ${node.found.name}`, steps);
    }
    return changed.answer;
  });
}

/** A file of the project as its text, for the agent a person set: that of an item, by the path of its document, or one
    beside the items; with whether its text can be saved. */
export async function fileForAgent(
  opened: Opened,
  path: string,
): Promise<{ text: string; version: string; editable: boolean }> {
  const file = await fileAt(opened.disk, path);
  if (file.notText) {
    throw new Refused('invalid', `${path} is not opened. ${file.notText}`);
  }
  return { text: file.text, version: file.version, editable: file.editable && !file.readOnly };
}

/** Changes the text of a file of the project for the agent a person set, as a person who types in it does: worked out
    from the file as it is when its turn comes, and written as one command under a label of its own. A change that
    leaves the text as it was writes nothing. Answers whether anything was written. */
export function changeFileForAgent(
  workspace: Workspace,
  opened: Opened,
  call: Call,
  path: string,
  label: string,
  change: (text: string) => string,
): Promise<boolean> {
  return inTurn(opened, async () => {
    const { text: was, version, editable } = await fileForAgent(opened, path);
    if (!editable) {
      throw new Refused(READ_ONLY, `${path} cannot be changed here.`);
    }
    const now = change(was);
    const { step } = await saving(opened, path, version, now);
    if (step) {
      await carryOut(workspace, opened, call, label, [step, ...(await followed(workspace, opened, path, now))]);
    }
    return !!step;
  });
}
