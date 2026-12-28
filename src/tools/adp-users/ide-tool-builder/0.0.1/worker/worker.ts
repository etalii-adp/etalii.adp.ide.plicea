/* The Tool builder's work beside the service (../work.ts): it checks, builds and runs the code of a tool against
   Plicea's own sources, which it holds with the compiler, and answers what an agent asks of those sources. The compiler
   and the sources are unpacked when they are first asked for. */
import type { ToolWork } from '../../../../../core/platform/service/tool-work';
import type { Asked, Built, Checked, Said, ToolCode } from '../format/work';
import { found, guide, listed, readOf, toolsOf } from './api';
import { packaged } from './build';
import { codeFindings } from './check';
import type { TypeScript } from './compiler';
import { copied } from './copy';
import { iconsFor, unknownIcon } from './icons';
import { type Plicea, plicea } from './plicea';
import { tested } from './run';
import { tried } from './try';

const PLICEA = 'dev';

let compiler: Promise<{ readonly ts: TypeScript; readonly language: Readonly<Record<string, string>> }> | undefined;
const compiling = () =>
  (compiler ??= Promise.all([import('typescript-6'), import('package-texts:typescript-6/lib/lib*.d.ts')]).then(
    ([{ default: ts }, { texts }]) => ({ ts, language: texts }),
  ));

async function checked(known: Plicea, code: ToolCode): Promise<Checked> {
  const { ts, language } = await compiling();
  return { findings: [...codeFindings(ts, known, code, language), ...unknownIcon(known, code)] };
}
async function built(known: Plicea, code: ToolCode): Promise<Built> {
  const { ts } = await compiling();
  const { findings } = await checked(known, code);
  return findings.some(one => one.severity === 'error')
    ? { findings }
    : { findings, ...packaged(ts, known, code, PLICEA) };
}

const said = (words: string): Said => ({ said: words });

async function answered(asked: Asked): Promise<unknown> {
  const known = await plicea();
  switch (asked.do) {
    case 'check':
      return checked(known, asked);
    case 'build':
      return built(known, asked);
    case 'test':
      return tested((await compiling()).ts, known, asked, asked.only);
    case 'try':
      return tried((await compiling()).ts, known, asked, asked);
    case 'copy':
      return copied((await compiling()).ts, known, asked.tool);
    case 'guide':
      return said(guide(known, asked.topic));
    case 'find':
      return said(found(known, asked.words, asked.tool));
    case 'list':
      return said(listed(known, asked.folder));
    case 'read':
      return said(readOf(known, asked.path, asked.from, asked.lines));
    case 'icons':
      return iconsFor(known, asked.words);
    case 'tools':
      return toolsOf(known);
  }
}

export const work: ToolWork = {
  run: request => answered(request as Asked),
};
