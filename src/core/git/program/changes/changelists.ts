/* Changelists (FR-029, FR-042; research R14): named groups of changes, as a JetBrains IDE has them. They are the IDE's
   own and nothing of git's: a person's, of one project, kept in the data folder of the system and in no repository.
   There is always one, exactly one is active, and a changed file that was put in none is in the active one. Beside
   them: the messages the person committed with, and the branches the person checked out, the last one first. */
import { log } from '../../../log';
import { parse, stringify } from 'yaml';
import { Refused } from '../../../storage/backend';
import { CHANGES, RECENT_BRANCHES, RECENT_MESSAGES } from '../../../storage/changes';
import { newShortGuid } from '../../../storage/ids';
import { gitHost } from '../../port';
import { perhaps, present } from '../../../platform/present';
import { drop } from '../../../platform/drop';

export interface Changelist {
  id: string;
  name: string;
  active: boolean;
}
export interface Lists {
  changelists: Changelist[];
  /* the changed files that were put in a changelist, by their path from the project's root folder; a file that is
     not here is in the active one */
  files: Record<string, string>;
  messages: string[];
  branches: string[];
}

const start = (): Lists => ({ changelists: [{ ...CHANGES, active: true }], files: {}, messages: [], branches: [] });
const text = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '';

/* What a file holds, as lists that hold together whatever was written into the file by hand: at least one list,
   each with an id and a name of its own, exactly one active, and no file in a list that is not there. */
export function listsOf(kept: string | null): Lists {
  let read: Partial<Lists> | null = null;
  try {
    read = kept ? (parse(kept) as Partial<Lists> | null) : null;
  } catch (error) {
    /* a file nobody can read is as no file */
    log.debug('git/program/changes/changelists', 'An error was let go', error);
  }
  if (!read || typeof read !== 'object') {
    return start();
  }
  const changelists: Changelist[] = [];
  for (const one of Array.isArray(read.changelists) ? read.changelists : []) {
    if (!perhaps(one) || !text(one.id) || !text(one.name)) {
      continue;
    }
    if (changelists.some(list => list.id === one.id || list.name.toLowerCase() === one.name.trim().toLowerCase())) {
      continue;
    }
    changelists.push({ id: one.id, name: one.name.trim(), active: one.active === true });
  }
  if (!changelists.length) {
    changelists.push({ ...CHANGES, active: true });
  }
  const active = changelists.find(list => list.active) ?? changelists[0];
  for (const list of changelists) {
    list.active = list === active;
  }
  const files: Record<string, string> = {};
  for (const [path, id] of Object.entries(read.files && typeof read.files === 'object' ? read.files : {})) {
    if (changelists.some(list => list.id === id && !list.active)) {
      files[path] = id;
    }
  }
  const messages = (Array.isArray(read.messages) ? read.messages : []).filter(text).slice(0, RECENT_MESSAGES);
  const branches = (Array.isArray(read.branches) ? read.branches : []).filter(text).slice(0, RECENT_BRANCHES + 1);
  return { changelists, files, messages, branches };
}

const activeOf = (lists: Lists): Changelist =>
  present(
    lists.changelists.find(list => list.active),
    'lists.changelists.find(list => list.active)',
  );
/* the changelist a changed file is in */
export const listOf = (lists: Lists, path: string): string => lists.files[path] ?? activeOf(lists).id;

function named(lists: Lists, given: string, but = ''): string {
  const name = given.trim();
  if (!name) {
    throw new Refused('invalid', 'A changelist needs a name.');
  }
  if (lists.changelists.some(list => list.id !== but && list.name.toLowerCase() === name.toLowerCase())) {
    throw new Refused('taken', `There is a changelist called ${name} already.`);
  }
  return name;
}
function found(lists: Lists, id: string): Changelist {
  const list = lists.changelists.find(one => one.id === id);
  if (!list) {
    throw new Refused('gone', 'That changelist is no longer there.');
  }
  return list;
}
/* Another changelist is the active one. The files that are changed now and were put in none stay in the one that was
   active when they changed, as in a JetBrains IDE; `changed` names them. */
function activate(lists: Lists, list: Changelist, changed: readonly string[]): void {
  const was = activeOf(lists);
  if (was === list) {
    return;
  }
  for (const path of changed) {
    lists.files[path] ??= was.id;
  }
  for (const one of lists.changelists) {
    one.active = one === list;
  }
  for (const [path, id] of Object.entries(lists.files)) {
    if (id === list.id) {
      drop(lists.files, path);
    }
  }
}

/* Each changes the lists it is handed, and refuses what cannot be. */
export function add(lists: Lists, name: string, active: boolean, changed: readonly string[]): Changelist {
  const list: Changelist = { id: newShortGuid(), name: named(lists, name), active: false };
  lists.changelists.push(list);
  if (active) {
    activate(lists, list, changed);
  }
  return list;
}
/* Renames a changelist, to a name no other has. */
export function rename(lists: Lists, id: string, name: string): void {
  const list = found(lists, id);
  list.name = named(lists, name, list.id);
}
/* the active changelist stays, as every change has to be in one; the files of one that goes are in the active one */
export function remove(lists: Lists, id: string): void {
  const list = found(lists, id);
  if (list.active) {
    throw new Refused('invalid', `${list.name} is the active changelist. Set another one active first.`);
  }
  lists.changelists = lists.changelists.filter(one => one !== list);
  for (const [path, of] of Object.entries(lists.files)) {
    if (of === list.id) {
      drop(lists.files, path);
    }
  }
}
/* Makes a changelist the active one, into which changes that are in no other go. */
export function setActive(lists: Lists, id: string, changed: readonly string[]): void {
  activate(lists, found(lists, id), changed);
}
/* Moves files into a changelist. */
export function move(lists: Lists, paths: readonly string[], id: string): void {
  const list = found(lists, id);
  for (const path of paths) {
    if (list.active) {
      drop(lists.files, path);
    } else {
      lists.files[path] = list.id;
    }
  }
}
/* a file that is no longer changed is in no changelist; true where that took one out */
export function prune(lists: Lists, changed: ReadonlySet<string>): boolean {
  let pruned = false;
  for (const path of Object.keys(lists.files)) {
    if (!changed.has(path)) {
      drop(lists.files, path);
      pruned = true;
    }
  }
  return pruned;
}
/* a branch that was checked out is the first of the recent ones */
export function checkedOut(lists: Lists, branch: string): void {
  lists.branches = [branch, ...lists.branches.filter(recent => recent !== branch)].slice(0, RECENT_BRANCHES + 1);
}
/* Remembers the message of a commit at the top of the recent ones. */
export function committedWith(lists: Lists, message: string): void {
  lists.messages = [message, ...lists.messages.filter(recent => recent !== message)].slice(0, RECENT_MESSAGES);
}

/* ---- kept ---------------------------------------------------------------------------------------------------------- */

/* The lists of the accounts of one project, each read from its file when it is asked for first and written when it
   changed. */
export class KeptLists {
  private readonly read = new Map<string, Promise<Lists>>();

  private readonly file: (accountId: string) => string;

  /* `file` says where an account's lists are kept */
  constructor(file: (accountId: string) => string) {
    this.file = file;
  }

  of(accountId: string): Promise<Lists> {
    let lists = this.read.get(accountId);
    if (!lists) {
      this.read.set(accountId, (lists = gitHost().read(this.file(accountId)).then(listsOf)));
    }
    return lists;
  }
  /* Changes an account's lists and keeps them. Where the change is refused, they are as they were. */
  async change<T>(accountId: string, change: (lists: Lists) => T): Promise<T> {
    const lists = await this.of(accountId);
    const before = structuredClone(lists);
    try {
      const done = change(lists);
      await gitHost().write(this.file(accountId), stringify(lists));
      return done;
    } catch (error) {
      Object.assign(lists, before);
      throw error;
    }
  }
}
