/* The tasks of a feature's tasks.md, a tick of one of them, and the prompt that hands tasks to an agent (etalii.adp
   spec 112, contracts/spec-kit-reading.md, sections 4 and 5). Nothing here reads or writes a file. */

import { leading, nth } from '../../../../../../core/platform/present';
export interface Task {
  /* its line in the file, from 0 */
  readonly line: number;
  readonly id: string;
  readonly done: boolean;
  readonly parallel: boolean;
  readonly story?: string;
  /* its line as written after its box: the id, its marks and its text */
  readonly written: string;
  /* its text without its id and marks */
  readonly text: string;
  /* the files it names */
  readonly files: readonly string[];
  /* the index of its phase */
  readonly phase: number;
}
export interface Phase {
  readonly title: string;
  readonly line: number;
}
export interface TaskFile {
  readonly tasks: readonly Task[];
  readonly phases: readonly Phase[];
}

const TASK = /^(\s*- \[)( |x|X)(\] )(T\d+)\b(.*)$/;

/* the tasks and phases of a tasks.md; a task before every heading is in a phase without a title */
export function readTasks(text: string): TaskFile {
  const tasks: Task[] = [];
  const phases: Phase[] = [];
  const lines = text.split('\n');
  for (const [line, raw] of lines.entries()) {
    const plain = raw.replace(/\r$/, '');
    if (plain.startsWith('## ')) {
      phases.push({ title: plain.slice(3).trim(), line });
      continue;
    }
    const found = TASK.exec(plain);
    if (!found) {
      continue;
    }
    if (!phases.length) {
      phases.push({ title: '', line: -1 });
    }
    const [, , box, , id, rest] = leading(found, 6);
    const story = /\[(US\d+)\]/.exec(rest)?.[1];
    const files = [...rest.matchAll(/`([^`\s]+)`/g)].map(one => nth(one, 1)).filter(one => /[/.]/.test(one));
    tasks.push({
      line,
      id,
      done: box !== ' ',
      parallel: rest.includes('[P]'),
      ...(story ? { story } : {}),
      written: id + rest,
      text: rest.replace(/^\s*(\[(P|US\d+)\]\s*)*/, '').trim(),
      files,
      phase: phases.length - 1,
    });
  }
  return { tasks, phases };
}

/* The text with the tasks on the given lines ticked or unticked: the one character in each box changes and no other
   (contract, section 4). A line that is no task is left as it is. */
export function ticked(text: string, lines: readonly number[], done: boolean): string {
  const all = text.split('\n');
  for (const line of lines) {
    const found = TASK.exec((all[line] ?? '').replace(/\r$/, ''));
    if (!found) {
      continue;
    }
    const at = nth(found, 1).length;
    all[line] =
      nth(all, line).slice(0, at) + (done ? (found[2] === ' ' ? 'x' : found[2]) : ' ') + nth(all, line).slice(at + 1);
  }
  return all.join('\n');
}

/* "T1", "T1 and T2", "T1, T2 and T3" */
const listed = (ids: readonly string[]): string =>
  ids.length < 2 ? (ids[0] ?? '') : `${ids.slice(0, -1).join(', ')} and ${ids[ids.length - 1]}`;

/* The prompt that hands tasks of a feature to an agent (contract, section 5), in the order of the file. */
export function promptOf(folder: string, tasks: readonly Task[]): string {
  const ordered = [...tasks].sort((a, b) => a.line - b.line);
  const which = ordered.length === 1 ? `task ${nth(ordered, 0).id}` : `tasks ${listed(ordered.map(one => one.id))}`;
  return `Implement ${which} of the Spec Kit feature ${folder}/ (see its tasks.md, spec and plan):\n\n${ordered
    .map(one => one.written)
    .join('\n')}\n`;
}
