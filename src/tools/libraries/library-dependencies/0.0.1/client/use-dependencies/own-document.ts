/* The document the page of the dependencies keeps itself, in a file beside the program (kept.ts): what it is now, also
   while a change of it is on its way to the file, and the one way it is changed. */
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { type DependenciesDocument, readDependencies, writeDependencies } from '../../kept';
import { ignored } from '../../../../../../core/log';
import type { Item, ToolHost } from '../../../../../../core/client/portal/tool/kit';
import type { DependenciesLanguage } from '../../language';

/** What a document becomes: another one, the one that is given stays as it is. */
export type Made = (doc: DependenciesDocument) => DependenciesDocument;

/** The document, and how it is changed. */
export interface OwnDocument {
  /* what the file holds; nothing where there is none yet */
  readonly kept: DependenciesDocument | undefined;
  /* what shows; nothing until something was read */
  readonly document: DependenciesDocument | undefined;
  /* whether it is known what the file holds, or that there is none */
  readonly known: boolean;
  /* changes what shows at once and writes it; answers whether it was written, or shows where nothing can be */
  readonly save: (made: Made) => Promise<boolean>;
}
/* what it is handed */
interface OwnDocumentGiven {
  readonly language: DependenciesLanguage;
  readonly item: Item;
  readonly host: ToolHost;
  /* the level the file is in, and its name there */
  readonly at: { readonly owner: Item; readonly name: string };
  readonly locked: string | null;
}

/** The document of an item, for as long as its page shows. */
export function useOwnDocument({ language, item, host, at, locked }: OwnDocumentGiven): OwnDocument {
  const fileNow = (): { text: string; version: string } | undefined => {
    const file = host.hierarchy.file(at.owner, at.name, true);
    return file && !file.notText ? file : undefined;
  };
  /* what was just read or moved and is on its way to the file, shown meanwhile, and all there is where nothing of this
     project can be changed */
  const [ahead, setAhead] = useState<DependenciesDocument>();
  const text = fileNow()?.text;
  const kept = useMemo(() => (text === undefined ? undefined : readDependencies(text).document), [text]);
  /* a file of another language's diagram is none of this one's: both are kept under the one name */
  const own = kept && (!kept.language || kept.language === language.id) ? kept : undefined;
  const document = ahead ?? (own?.read ? own : undefined);
  /* the document as the last change left it, which the next is made on, also before the page is drawn again */
  const newest = useRef(document);
  newest.current = document;
  /* the last writing, how many are on their way, and the text the last of them was written over or wrote */
  const writing = useRef<Promise<unknown>>(Promise.resolve());
  const going = useRef(0);
  const over = useRef(text);

  /* done once the file that was added is read, which the next change is written over */
  const arrived = (): Promise<void> =>
    new Promise(done => {
      const stop = host.hierarchy.onArrive(() => {
        if (fileNow()) {
          stop();
          done();
        }
      });
      if (fileNow()) {
        stop();
        done();
      }
    });
  /* writes a change over the file as the writing before left it; where somebody else changed it meanwhile the change is
     made again on what that one wrote */
  const write = async (made: Made, to: DependenciesDocument): Promise<void> => {
    const there = fileNow();
    if (!there) {
      over.current = writeDependencies(to);
      const added = await host.hierarchy.addFile(item, at.name, new TextEncoder().encode(over.current));
      if (added?.split('/').at(-1) === at.name) {
        await arrived();
      }
      return;
    }
    const mine = there.text === over.current;
    const next = writeDependencies(mine ? to : made(readDependencies(there.text).document));
    await host.hierarchy.saveFile(at.owner, at.name, next, there.version);
    over.current = next;
  };
  const save = async (made: Made): Promise<boolean> => {
    const to = made(newest.current ?? readDependencies('').document);
    newest.current = to;
    setAhead(to);
    if (locked) {
      return true;
    }
    if (!going.current) {
      over.current = fileNow()?.text;
    }
    going.current += 1;
    const written = writing.current.then(() => write(made, to));
    writing.current = written.catch(ignored('library-dependencies/own-document'));
    host.hierarchy.onItsWay(writing.current);
    try {
      await written;
      return true;
    } catch (error) {
      host.hierarchy.refused(error);
      return false;
    } finally {
      going.current -= 1;
      /* the file holds it by now, or refused it */
      if (!going.current && fileNow()) {
        setAhead(undefined);
      }
    }
  };
  /* the file is another by now: it is what shows again, unless something is still on its way to it */
  useEffect(() => {
    if (!locked && !going.current) {
      setAhead(undefined);
    }
  }, [text]);
  return { kept, document, known: !!host.hierarchy.file(at.owner, at.name, true), save };
}
