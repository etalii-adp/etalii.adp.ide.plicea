/* Files a person gives a report: one they choose on their computer, a picture as the address that holds its bytes, and
   the files beside the report that it reads its data from. */
import { useEffect, useRef, useState } from 'preact/hooks';
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { Files } from '../format/format';

/* the largest picture that is put in a report, in bytes: it is written in its text */
const LARGEST = 4 * 1024 * 1024;
/** Has a person choose a file; undefined where they choose none. */
export function chooseFile(accept: string): Promise<File | undefined> {
  return new Promise(done => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = accept;
    input.addEventListener('change', () => {
      done(input.files?.[0]);
    });
    input.addEventListener('cancel', () => {
      done(undefined);
    });
    input.click();
  });
}
/** A picture of a file, as an address that holds its bytes. */
export async function pictureOf(file: File): Promise<string> {
  if (file.size > LARGEST) {
    throw new Error(`${file.name} is larger than 4 MB, which is too much to keep in a report. Make it smaller first.`);
  }
  return new Promise((done, refused) => {
    const reader = new FileReader();
    reader.addEventListener('load', () => {
      done(typeof reader.result === 'string' ? reader.result : '');
    });
    reader.addEventListener('error', () => {
      refused(new Error(`${file.name} could not be read.`));
    });
    reader.readAsDataURL(file);
  });
}
/** The texts of the files beside a report, asked for once each and again whenever a document of the project arrives. */
export function useFiles(host: ToolHost, item: Item, paths: readonly string[]): Files {
  const [read, keep] = useState<ReadonlyMap<string, string | undefined>>(new Map());
  const asked = useRef(0);
  const names = paths.join('\n');
  useEffect(() => {
    if (!names) {
      return undefined;
    }
    let gone = false;
    const ask = (): void => {
      const turn = ++asked.current;
      void Promise.all(
        names.split('\n').map(async path => {
          try {
            return [path, new TextDecoder().decode(await host.hierarchy.bytes(item, path))] as const;
          } catch {
            return [path, undefined] as const;
          }
        }),
      ).then(found => {
        if (!gone && turn === asked.current) {
          keep(was => (found.every(([path, text]) => was.has(path) && was.get(path) === text) ? was : new Map(found)));
        }
      });
    };
    ask();
    const stop = host.hierarchy.onArrive(ask);
    return () => {
      gone = true;
      stop();
    };
  }, [item.id, names]);
  return path => (read.has(path) ? read.get(path) : null);
}
