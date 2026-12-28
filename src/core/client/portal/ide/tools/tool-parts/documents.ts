/* The documents of a tool that shows one and changes it (editor.ts): as the tool reads each, where the elements of one
   went when it changed, and how a change of it is made. */
import type { DeepReadonly, Item } from '../../types';
import type { Followed, Moves } from '../../../../contract/contract';
import { openedProject } from '../../storage';
import { edit, editSeveral } from '../tool-parts';
import { followSteps, meantFor } from './followed';

/** The documents of a tool, as its editor reads, follows and changes them. */
export function documentsOf<T>(tool: { empty: () => T; text?: boolean; follow?: Followed<T>; asks?: boolean }): {
  docOf: (item: Item) => DeepReadonly<T> | null | undefined;
  follow: Followed<T> | undefined;
  changed: (
    item: Item,
    drawn: DeepReadonly<T> | null | undefined,
    by: (doc: T, at: Moves['at']) => void,
  ) => Promise<unknown>;
} {
  type Doc = DeepReadonly<T>;
  /* the document of an item as the tool reads it: a text as { text }, the same object for as long as the text is */
  const boxed = new Map<string, { text: string; box: T }>();
  const { saw, follow } = followSteps<T>(tool.follow);
  const docNow = (item: Item): DeepReadonly<T> | null | undefined => {
    if (!tool.text) {
      return openedProject().content.doc<T>(item);
    }
    const text = openedProject().content.doc<unknown>(item);
    if (text === undefined || text === null) {
      return text;
    }
    const said = typeof text === 'string' ? text : '';
    let kept = boxed.get(item.id);
    if (kept?.text !== said) {
      const box: object = { text: said };
      kept = { text: said, box: box as T };
      boxed.set(item.id, kept);
    }
    return kept.box as DeepReadonly<T>;
  };
  const docOf = (item: Item): Doc | null | undefined => {
    const doc = docNow(item);
    saw(item.id, doc);
    return doc;
  };
  /* Changes the document, as a change meant for the one the tool was drawn with: a text as the text the tool made of
     it, merged with what reached it since. A tool that asks is given the newest, with where its elements are in it. */
  const changed = (
    item: Item,
    drawn: Doc | null | undefined,
    by: (doc: T, at: Moves['at']) => void,
  ): Promise<unknown> => {
    const earlier = tool.asks ? (): undefined => undefined : meantFor(drawn, follow);
    const goes = (element: string): string | undefined => {
      const now = docOf(item);
      return follow && drawn && now && !earlier(now) ? follow(drawn, now).at(element) : element;
    };
    if (!tool.text) {
      return edit(
        item,
        tool.empty(),
        doc => {
          by(doc, goes);
        },
        item,
        earlier,
      );
    }
    return editSeveral(() => {
      const now = docOf(item);
      const was = now ? (earlier(now) as { text: string } | undefined) : undefined;
      const from = was ? was.text : openedProject().content.doc<unknown>(item);
      const before = typeof from === 'string' ? from : (tool.empty() as { text: string }).text;
      const box = { text: before };
      by(box as T, goes);
      return box.text === before ? undefined : [{ item, doc: box.text, from: before }];
    }, 'Change');
  };
  return { docOf, follow, changed };
}
