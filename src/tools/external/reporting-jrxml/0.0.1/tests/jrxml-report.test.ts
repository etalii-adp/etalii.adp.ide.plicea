/* The JasperReports report: what every report format is tried on (library-report, tests/proves.ts). */
import { test } from 'node:test';
import { proofsOf } from '../../../../libraries/library-report/0.0.1/tests/proves';
import { newEmptyFile, newExampleFile } from '../disk/starter';
import { jrxml } from '../format/format';
import { agent } from '../service/agent/agent';

const proofs = proofsOf({
  format: jrxml,
  agent,
  empty: newEmptyFile(),
  example: newExampleFile('Quarter figures'),
  section: 'title',
  sum: '$V{Load_Sum}',
});
for (const [name, run] of proofs) {
  test(name, run);
}
