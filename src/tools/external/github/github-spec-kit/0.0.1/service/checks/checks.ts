/* What is wrong in a Spec Kit project's .speckit.yaml, as its designer reads it (document.ts, rootOf): YAML, whose root
   names the folder that holds .specify/ and specs/, from the folder of the file and never out of it. */
import { parse } from 'yaml';
import type { DocumentChecks } from '../../../../../../../core/platform/service/statement';
import { isObject, said } from '../../../../../../../core/platform/service/checking';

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
    return ['it is not a mapping of keys to values, as root: .'];
  }
  if (read.root !== undefined && typeof read.root !== 'string') {
    found.push('root is not a text: the folder that holds .specify/ and specs/, as .');
  } else if (typeof read.root === 'string' && read.root.split('/').includes('..')) {
    found.push(
      `root leads out of the folder of the file (${read.root}): the designer shows the folder of the file instead`,
    );
  }
  return said(found);
};
