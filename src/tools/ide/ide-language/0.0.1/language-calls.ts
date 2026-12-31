/* Answers what a page asks of a language: help, places, names and fixes. */
import type { LanguageSaid, LanguageStateOf } from './served';
import type { ToolCalls } from '../../../../core/platform/service/tool-call';
import type { ToolServiceHost } from '../../../../core/platform/service/tool-service';
import { languageState, languageTrust } from './sessions/session-of';
import { foundSaid, stateSaid } from './service/agent/functions';
import { FILE, FIX, NONE, PLACE, type Place, RENAME, SHOWN, type Shown } from './call-shapes';
import {
  languageAsk,
  languageClosed,
  languageFile,
  languageMarks,
  languageRestart,
  languageText,
  languageWays,
} from './language-ways';
import {
  type LanguageCompleted,
  type LanguageDescribed,
  type LanguageFixes,
  type LanguagePlace,
  type LanguageRenamed,
  MOST_PLACES,
  completedOf,
  describedOf,
  edited,
  editsOf,
  fixesSaid,
  listedWays,
  placesOf,
  wayOf,
} from './service/calls/calls';
import { nonEmpty } from '../../../../core/platform/present';

/* ---- the calls -------------------------------------------------------------------------------------------------- */

/** The calls of a language tool, for the language it says. */
export function languageCalls(said: LanguageSaid): ToolCalls {
  const label = said.name;
  /* how an answer is said to the agent: in its words, and where it holds nothing, why, where that is because the
     language service does not run (FR-042) */
  const orWhyNot = <R>(words: (answer: R) => string | undefined, nothing: string) => ({
    said: (answer: R): string => nonEmpty(words(answer)) ?? nothing,
    saidWith: async (answer: R, _: unknown, host: ToolServiceHost): Promise<string> => {
      const told = words(answer);
      if (told) {
        return told;
      }
      const state = await languageState(said, host);
      return state.state === 'running' ? nothing : stateSaid(state);
    },
  });
  return {
    state: {
      title: `Say how the ${label} language service is`,
      arguments: NONE,
      run: (_: Record<string, never>, host): Promise<LanguageStateOf> => languageState(said, host),
      agent: {
        description: `Says how the ${label} language service of the project is: whether it runs, why not where it does not, its version and what it can answer. It starts nothing.`,
        meta: { title: `State of ${label}`, effect: { does: 'reads', repeatable: true } },
        said: stateSaid,
      },
    },
    opened: {
      title: `Tell the ${label} language service a file is shown`,
      arguments: SHOWN,
      run: async ({ file, text, version }: Shown, host) => {
        await languageText(said, host, file, text, version);
        return null;
      },
    },
    typed: {
      title: `Tell the ${label} language service what was typed`,
      arguments: SHOWN,
      run: async ({ file, text, version }: Shown, host) => {
        await languageText(said, host, file, text, version);
        return null;
      },
    },
    closed: {
      title: `Tell the ${label} language service a file is no longer shown`,
      arguments: { type: 'object', properties: { file: FILE }, required: ['file'] },
      run: ({ file }: { file: string }, host) => {
        languageClosed(said, host, file);
        return null;
      },
    },
    describe: {
      title: `Describe a place in a ${label} file`,
      arguments: PLACE,
      run: async (place: Place, host): Promise<LanguageDescribed | null> => {
        const asked = await languageAsk(said, host, 'describe', 'textDocument/hover', place);
        return asked ? describedOf(asked.answer) : null;
      },
      agent: {
        description: `Says what the ${label} language service knows of the name at a place in a file: its kind, its type and its documentation.`,
        meta: { title: `Describe in ${label}`, effect: { does: 'reads', repeatable: true } },
        ...orWhyNot(
          (answer: LanguageDescribed | null) => answer?.text,
          'The language service says nothing of this place.',
        ),
      },
    },
    complete: {
      title: `Complete at a place in a ${label} file`,
      arguments: PLACE,
      run: async (place: Place, host): Promise<LanguageCompleted> => {
        const asked = await languageAsk(said, host, 'complete', 'textDocument/completion', place, {
          context: { triggerKind: 1 },
        });
        return asked
          ? completedOf(asked.answer, place, await languageFile(said, host, place.file))
          : { items: [], more: false };
      },
    },
    definition: {
      title: `Find the definition of a name in a ${label} file`,
      arguments: PLACE,
      run: async (place: Place, host): Promise<LanguagePlace[]> => {
        const asked = await languageAsk(said, host, 'definition', 'textDocument/definition', {
          ...place,
          version: undefined,
        });
        return asked ? placesOf(asked.answer, asked.address).slice(0, MOST_PLACES) : [];
      },
      agent: {
        description: `Says where the name at a place in a ${label} file is defined, as files of the project with a line and a column. A definition outside the project is left out.`,
        meta: { title: `Definition in ${label}`, effect: { does: 'reads', repeatable: true } },
        ...orWhyNot(
          (answer: readonly LanguagePlace[]) => answer.map(one => `${one.file}:${one.line}:${one.column}`).join('\n'),
          'No definition in the project was found.',
        ),
      },
    },
    uses: {
      title: `Find the uses of a name in a ${label} file`,
      arguments: PLACE,
      run: async (place: Place, host): Promise<Array<LanguagePlace & { text: string }>> => {
        const asked = await languageAsk(
          said,
          host,
          'uses',
          'textDocument/references',
          { ...place, version: undefined },
          { context: { includeDeclaration: true } },
          30_000,
        );
        if (!asked) {
          return [];
        }
        const places = placesOf(asked.answer, asked.address).slice(0, MOST_PLACES);
        const lines = new Map<string, string[]>();
        for (const file of new Set(places.map(one => one.file))) {
          lines.set(file, (await languageFile(said, host, file))?.split('\n') ?? []);
        }
        return places.map(one => ({
          ...one,
          text: (lines.get(one.file)?.[one.line - 1] ?? '').replace(/\r$/, '').trim().slice(0, 300),
        }));
      },
      agent: {
        description: `Lists where the name at a place in a ${label} file is used in the project, each with its file, line, column and the text of the line. At most ${MOST_PLACES} are answered.`,
        meta: { title: `Uses in ${label}`, effect: { does: 'reads', repeatable: true } },
        ...orWhyNot(
          (answer: ReadonlyArray<LanguagePlace & { text: string }>) =>
            answer.map(one => `${one.file}:${one.line}:${one.column}: ${one.text}`).join('\n'),
          'No use in the project was found.',
        ),
      },
    },
    rename: {
      title: `Rename a name in every ${label} file that uses it`,
      arguments: RENAME,
      run: async (
        { file, line, column, to, apply }: Place & { to: string; apply: boolean },
        host,
      ): Promise<LanguageRenamed> => {
        const asked = await languageAsk(
          said,
          host,
          'rename',
          'textDocument/rename',
          { file, line, column },
          { newName: to },
          30_000,
        );
        if (!asked) {
          const state = await languageState(said, host);
          throw new Error(
            state.state === 'running'
              ? `The ${label} language service cannot rename here. Nothing was changed.`
              : `${stateSaid(state)} Nothing was changed.`,
          );
        }
        const byFile = editsOf(asked.answer, asked.address);
        const files = [...byFile]
          .map(([one, edits]) => ({ file: one, changes: edits.length }))
          .sort((one, other) => (one.file < other.file ? -1 : one.file > other.file ? 1 : 0));
        if (!files.length) {
          throw new Error('There is nothing to rename at this place.');
        }
        if (!apply) {
          return { files, applied: false };
        }
        const { rewrite } = host;
        if (!rewrite) {
          throw new Error('Files of the project cannot be changed from here. Nothing was changed.');
        }
        const texts: Record<string, string> = {};
        for (const [one, edits] of byFile) {
          const text = await languageFile(said, host, one);
          if (text === undefined) {
            throw new Error(`${one} cannot be read as text. Nothing was changed.`);
          }
          texts[one] = edited(one, text, edits);
        }
        await rewrite(`Rename to ${to}`, texts);
        return { files, applied: true };
      },
      agent: {
        description: `Renames the name at a place in a ${label} file, in every file of the project that uses it, as one step of the history that one Undo takes back. With apply false nothing is changed and the files that would change are listed. All files change or none: where one cannot be changed, nothing is.`,
        meta: {
          title: `Rename in ${label}`,
          effect: { does: 'changes', repeatable: false },
          when: 'To give a function, a type or a variable another name everywhere it is used, rather than editing each file.',
        },
        said: (answer: LanguageRenamed) =>
          `${answer.applied ? 'Changed' : 'Would change'} ${answer.files.length} ${answer.files.length === 1 ? 'file' : 'files'}:\n${answer.files
            .map(one => `${one.file}: ${one.changes} ${one.changes === 1 ? 'place' : 'places'}`)
            .join('\n')}`,
      },
    },
    fixes: {
      title: `List the fixes at a place in a ${label} file`,
      arguments: PLACE,
      run: async (place: Place, host): Promise<LanguageFixes> => {
        const asked = await languageWays(said, host, place);
        return { fixes: asked ? listedWays(asked.ways, said).map(one => one.fix) : [] };
      },
      agent: {
        description: `Lists the ways the ${label} language service offers at a place in a file: the fixes of what it found there, and other changes of the code there, each with its number and title. A line that ends in a colon is a group, whose ways are listed under it. Apply one with the fix function.`,
        meta: { title: `Fixes in ${label}`, effect: { does: 'reads', repeatable: true } },
        ...orWhyNot(
          (answer: LanguageFixes) => fixesSaid(answer.fixes).join('\n'),
          'The language service offers nothing at this place.',
        ),
      },
    },
    fix: {
      title: `Apply a fix at a place in a ${label} file`,
      arguments: FIX,
      run: async (
        { file, line, column, version, fix, title, apply }: Place & { fix: string; title: string; apply: boolean },
        host,
      ): Promise<LanguageRenamed> => {
        const asked = await languageWays(said, host, { file, line, column, version });
        if (!asked) {
          const state = await languageState(said, host);
          throw new Error(
            state.state === 'running'
              ? `The ${label} language service offers no fixes here. Nothing was changed.`
              : `${stateSaid(state)} Nothing was changed.`,
          );
        }
        const chosen = wayOf(listedWays(asked.ways, said), fix);
        if (!chosen || chosen.fix.nested || chosen.fix.title !== title.trim()) {
          throw new Error(
            `The fixes of this place are others by now: there is no fix ${fix} named "${title}". Nothing was changed.`,
          );
        }
        const { way } = chosen;
        const resolved = async (): Promise<unknown> =>
          (await said.program?.fixes?.change?.(way, asked.ask)) ??
          ((await asked.ask('codeAction/resolve', way)) as { edit?: unknown } | null)?.edit;
        const byFile = editsOf(way.edit ?? (await resolved()), asked.address, 'fix');
        const files = [...byFile]
          .map(([one, edits]) => ({ file: one, changes: edits.length }))
          .sort((one, other) => (one.file < other.file ? -1 : one.file > other.file ? 1 : 0));
        if (!files.length) {
          throw new Error(`"${title}" changes nothing here, or needs something Plicea does not do.`);
        }
        if (!apply) {
          return { files, applied: false };
        }
        const { rewrite } = host;
        if (!rewrite) {
          throw new Error('Files of the project cannot be changed from here. Nothing was changed.');
        }
        const texts: Record<string, string> = {};
        for (const [one, edits] of byFile) {
          const text = await languageFile(said, host, one);
          if (text === undefined) {
            throw new Error(`${one} cannot be read as text. Nothing was changed.`);
          }
          texts[one] = edited(one, text, edits);
        }
        await rewrite(chosen.fix.title, texts);
        return { files, applied: true };
      },
      agent: {
        description: `Applies one of the ways the ${label} language service offers at a place in a file, by its number and title as the fixes function lists them, as one step of the history that one Undo takes back. With apply false nothing is changed and the files that would change are listed. All files change or none.`,
        meta: {
          title: `Apply a fix in ${label}`,
          effect: { does: 'changes', repeatable: false },
          when: 'To put right what the language service found, as an unused name or a missing import, the way the language service itself does it.',
        },
        said: (answer: LanguageRenamed) =>
          `${answer.applied ? 'Changed' : 'Would change'} ${answer.files.length} ${answer.files.length === 1 ? 'file' : 'files'}:\n${answer.files
            .map(one => `${one.file}: ${one.changes} ${one.changes === 1 ? 'place' : 'places'}`)
            .join('\n')}`,
      },
    },
    findings: {
      title: `Say what the ${label} language service found`,
      arguments: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description:
              'A file or a folder, by its address from the root of the project; empty for the whole project. What was found in it, or in every file under it, is answered.',
            maxLength: 1000,
          },
        },
        required: ['path'],
      },
      run: ({ path }: { path: string }, host) => languageMarks(said, host, path),
      agent: {
        description: `Lists the errors, warnings and remarks the ${label} language service found in a file or under a folder of the project, as the Problems show them. It starts the language service where it rests. A file is looked at for the answer where nobody has it open; under a folder, what the language service has not looked at yet is not listed.`,
        meta: { title: `Findings of ${label}`, effect: { does: 'reads', repeatable: true } },
        said: foundSaid,
      },
    },
    /* a person's answer alone: it is no function of the agent, and the host of a call the agent makes has no way to
       answer (FR-043) */
    trust: {
      title: `Say whether the project is trusted to run its code for the ${label} language service`,
      arguments: {
        type: 'object',
        properties: {
          trusted: { type: 'boolean', description: 'Whether the person trusts the project to run its own code.' },
        },
        required: ['trusted'],
      },
      run: async ({ trusted }: { trusted: boolean }, host) => {
        await languageTrust(said, host, trusted);
        return null;
      },
    },
    restart: {
      title: `Restart the ${label} language service`,
      arguments: NONE,
      run: async (_: Record<string, never>, host) => {
        await languageRestart(said, host);
        return null;
      },
    },
  };
}
