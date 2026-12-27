/* ide-io as the program hands it to the Claude Project Viewer, over the files of tests/fixtures (or a folder a test
   made of them), with Anthropic answering what was recorded there, by path and page. Only tests read it. */
import { readFileSync, readdirSync, statSync, watch } from 'node:fs';
import type { ToolCallIo } from '../../../../../core/platform/service/tool-service';

export const FIXTURES = 'src/tools/adp-users/ai-anthropic-project/0.0.1/tests/fixtures';
export type Answers = Record<string, Record<string, unknown>>;

/** The files of the fixtures as ide-io hands them to a tool, and Anthropic answering what was recorded, by path and page. */
export function fixtureIo(answers: Answers = {}, stream = ''): ToolCallIo {
  return {
    home: '/home/me',
    files: {
      read: path => Promise.resolve(new Uint8Array(readFileSync(path))),
      readFrom: (path, at, length) =>
        Promise.resolve(new Uint8Array(readFileSync(path)).slice(at, length === undefined ? undefined : at + length)),
      list: folder =>
        Promise.resolve(
          readdirSync(folder).map(name => {
            const told = statSync(`${folder}/${name}`);
            return { name, folder: told.isDirectory(), size: told.size, changed: told.mtimeMs };
          }),
        ),
      watch: (folder, changed) => {
        const watcher = watch(folder, (_event, name) => {
          if (name) {
            changed([String(name)]);
          }
        });
        return () => {
          watcher.close();
        };
      },
    },
    run: () => Promise.resolve({ code: 0, out: '{}', err: '' }),
    start: () =>
      Promise.resolve({
        pid: 0,
        stop: () => {
          /* not needed here */
        },
      }),
    locate: () => Promise.resolve(undefined),
    connect: () => {
      return Promise.reject(new Error('no program speaks here'));
    },
    call: () => Promise.reject(new Error('it calls no address of a person')),
    open: () => Promise.reject(new Error('it opens no connection')),
    ask: address => {
      const url = new URL(address);
      if (url.pathname.endsWith('/events/stream')) {
        return Promise.resolve(new Response(stream, { status: 200 }));
      }
      const pages = answers[url.pathname];
      const page = url.searchParams.get('page') ?? '';
      if (!pages || !(page in pages)) {
        return Promise.resolve(new Response('{"error":{"message":"not recorded"}}', { status: 404 }));
      }
      return Promise.resolve(new Response(JSON.stringify(pages[page]), { status: 200 }));
    },
  };
}
