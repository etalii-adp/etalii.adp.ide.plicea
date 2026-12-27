/* A large notebook opens quickly (etalii.adp spec 123, SC-002, T022): 500 cells with 20 MB of outputs, as printed text,
   tables and pictures, are read and checked against the notebook format, which is all the editor does before it draws
   the first cells, well within the 2 s the first cells must show in. */
// tag: timing
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { readNotebook } from '../format/model';
import { findingsOfNotebook } from '../format/validate';

/* a notebook of cells cells whose outputs hold about bytes in all */
function large(cells: number, bytes: number): string {
  const each = Math.floor(bytes / cells / 3);
  const picture = 'iVBORw0KGgo'.padEnd(each, 'A');
  const table = `<table>${'<tr><td>1.0</td><td>2.0</td></tr>'.repeat(Math.ceil(each / 34))}</table>`.slice(0, each);
  const printed = `${'0123456789 '.repeat(Math.ceil(each / 11))}`.slice(0, each);
  const all = [];
  for (let at = 0; at < cells; at++) {
    all.push(
      at % 10 === 0
        ? { cell_type: 'markdown', id: `m${at}`, metadata: {}, source: [`## Part ${at / 10}`] }
        : {
            cell_type: 'code',
            id: `c${at}`,
            metadata: {},
            execution_count: at,
            source: [`result_${at} = compute(${at})\n`, `result_${at}`],
            outputs: [
              { output_type: 'stream', name: 'stdout', text: [printed] },
              {
                output_type: 'execute_result',
                execution_count: at,
                metadata: {},
                data: { 'text/html': [table], 'text/plain': [`<table of ${at}>`] },
              },
              { output_type: 'display_data', metadata: {}, data: { 'image/png': picture, 'text/plain': ['<Figure>'] } },
            ],
          },
    );
  }
  return JSON.stringify({ cells: all, metadata: {}, nbformat: 4, nbformat_minor: 5 }, null, 1);
}

test('500 cells with 20 MB of outputs are read and checked within 2 s', () => {
  const text = large(500, 22_500_000);
  assert.ok(text.length >= 20_000_000, `the notebook holds ${text.length} characters`);
  const from = performance.now();
  const notebook = readNotebook(text);
  const findings = findingsOfNotebook(notebook);
  const ms = performance.now() - from;
  assert.equal(notebook.cells.length, 500);
  assert.deepEqual(findings, []);
  console.log(`read and checked ${(text.length / 1e6).toFixed(1)} MB of 500 cells in ${ms.toFixed(0)} ms`);
  assert.ok(ms < 2000, `it took ${ms.toFixed(0)} ms`);
});
