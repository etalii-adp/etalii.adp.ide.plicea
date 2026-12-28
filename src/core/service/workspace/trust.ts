/* The projects a person trusts to run their own code on this computer (etalii.adp spec 126, FR-029, FR-030): a tool
   whose program can run code of the project it opens, as a build script, starts it only in a project the person who
   asks trusts. What a person answered is kept for that person in the program's data folder, by the folder the project
   is in, and never in the project: a project that is cloned, copied or received carries no answer with it, and its id
   carries none either, since a copy has the id of what it was copied from. A project the New Project wizard made on
   this computer is noted as trusted when it is made (stores/projects.ts). */
import { join, resolve } from 'node:path';
import type { ToolTrust } from '../../platform/service/tool-service';
import { readKept, writeKept } from './system';
import { drop } from '../../platform/drop';
import { ignored } from '../../log';

/* a person's answers: the folder of each project they answered for, and whether they trust it */
type Answers = Record<string, boolean>;

const fileOf = (data: string, account: string): string => join(data, 'trust', `${account}.json`);

async function answersIn(file: string): Promise<Answers> {
  const text = await readKept(file).catch(ignored('workspace/trust'));
  if (!text) {
    return {};
  }
  try {
    const read: unknown = JSON.parse(text);
    return read && typeof read === 'object' && !Array.isArray(read)
      ? Object.fromEntries(Object.entries(read).filter(([, answer]) => typeof answer === 'boolean'))
      : {};
  } catch {
    return {};
  }
}

/* one write of a person's answers at a time, so that two answers are both kept */
const writing = new Map<string, Promise<void>>();

/** Keeps a person's answer for the project in a folder: true trusts it, false does not, and undefined forgets the
    answer, so that the person is asked again. */
export async function trustKept(
  data: string,
  account: string,
  folder: string,
  answer: boolean | undefined,
): Promise<void> {
  const file = fileOf(data, account);
  const before = writing.get(file) ?? Promise.resolve();
  const now = before.catch(ignored('workspace/trust')).then(async () => {
    const answers = await answersIn(file);
    if (answer === undefined) {
      drop(answers, resolve(folder));
    } else {
      answers[resolve(folder)] = answer;
    }
    await writeKept(file, `${JSON.stringify(answers, null, 2)}\n`);
  });
  writing.set(file, now);
  try {
    await now;
  } finally {
    if (writing.get(file) === now) {
      writing.delete(file);
    }
  }
}

/** What a person answered for the project in a folder: undefined where they were not asked yet. */
export async function trustAnswered(data: string, account: string, folder: string): Promise<boolean | undefined> {
  await writing.get(fileOf(data, account))?.catch(ignored('workspace/trust'));
  return (await answersIn(fileOf(data, account)))[resolve(folder)];
}

/** The trust of a project as a tool's service is handed it: what the person who asks answered, and, only for a call a
    page of that person makes, a way to answer. */
export function toolTrust(data: string, account: string, folder: string, byPerson: boolean): ToolTrust {
  return {
    answered: () => trustAnswered(data, account, folder),
    ...(byPerson ? { answer: (trusted: boolean | undefined) => trustKept(data, account, folder, trusted) } : {}),
  };
}
