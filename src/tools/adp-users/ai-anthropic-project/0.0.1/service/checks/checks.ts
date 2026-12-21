/* What is wrong in a Claude project item's .claude-project.yaml, as its designer reads it (document.ts, chosenOf): YAML,
   a mapping whose project is the id of the Claude project it shows, or nothing where none was chosen yet, and whose
   name is what that project is called. Any other key is not read, and a source least of all: each person reads with the
   source their own settings choose (FR-010d). Each sentence is a warning. */
import { parse } from 'yaml';
import type { DocumentChecks } from '../../../../../../core/platform/service/statement';
import { isObject, said } from '../../../../../../core/platform/service/checking';

const KEYS = new Set(['project', 'name']);

export const checks: DocumentChecks = ({ text }) => {
  let read: unknown;
  try {
    read = parse(text);
  } catch (error) {
    return [`it is not YAML: ${(error instanceof Error ? error.message : String(error)).split('\n')[0]}`];
  }
  const found: string[] = [];
  if (read === null || read === undefined) {
    return found;
  }
  if (!isObject(read)) {
    return ['it is not a mapping of keys to values, as project: <id>'];
  }
  if (read.project !== undefined && read.project !== null && typeof read.project !== 'string') {
    found.push('project is not a text: the id of the Claude project it shows, chosen in the Properties');
  }
  if (read.name !== undefined && read.name !== null && typeof read.name !== 'string') {
    found.push('name is not a text: what the Claude project it shows is called');
  }
  if (typeof read.name === 'string' && !read.project) {
    found.push('name is set while no project is: choose the project in the Properties');
  }
  for (const key of Object.keys(read)) {
    if (key === 'source') {
      found.push('source is not read: the source is chosen in the tool’s settings, for each person, never in the file');
    } else if (!KEYS.has(key)) {
      found.push(`${key} is not read: the file holds project and name alone`);
    }
  }
  return said(found);
};
