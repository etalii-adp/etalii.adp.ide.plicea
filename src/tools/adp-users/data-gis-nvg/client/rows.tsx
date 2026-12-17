/* NATO Vector Graphics data (etalii.adp spec 117, FR-002, FR-003, FR-012): its elements as a table, searched, each with
   its type, key, label and symbol, what the symbol stands for once library-mil-sym named it, and its standard. The text is read whenever it changed; while it is not
   well-formed XML, the last document that could be read stays shown, marked as out of date, with where the text breaks. */
import type { VNode } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { LevelHead, Search, Side, type Item, type ToolHost } from '../../../../core/client/common/tool/kit';
import { ItemLabel } from '../../../ide/ide-links/client/public';
import { schemeOf } from '../../library-mil-sym/public';
import { ico } from '../../../ide/ide-symbols/client/public';
import { ELEMENT } from './shared';
import { allOf, readNvg, type NvgDocument, type NvgElement } from '../format/read';
import { drawSymbols, symbolNameOf } from './layers';

/* the last document of each item that could be read, by the item's id, and the text it was read from */
const readable = new Map<string, { text: string; document: NvgDocument }>();
/* the document of a text, read once for each text: where it breaks, the last one that could be read, with the fault */
export function documentOf(item: Item, text: string): { document: NvgDocument; stale?: NvgDocument['fault'] } {
  const kept = readable.get(item.id);
  if (kept?.text === text) return { document: kept.document };
  const document = readNvg(text);
  if (!document.fault) {
    readable.set(item.id, { text, document });
    return { document };
  }
  return kept ? { document: kept.document, stale: document.fault } : { document, stale: document.fault };
}

/* what a row of the table says of an element, in the words a search finds */
const said = (element: NvgElement): string =>
  [
    element.type,
    element.key,
    element.label ?? '',
    element.symbol ? `${element.symbol.scheme}:${element.symbol.code}` : '',
    symbolNameOf(element) ?? '',
    element.content ?? '',
    ...Object.entries(element.modifiers).map(([name, value]) => `${name} ${value}`),
  ]
    .join(' ')
    .toLowerCase();
const standardOf = (element: NvgElement): string =>
  element.symbol ? (schemeOf(element.symbol.scheme)?.label ?? element.symbol.scheme) : '';

export const Elements = ({
  host,
  item,
  text,
  up,
  picked,
  pick,
  menu,
  add,
}: {
  /* where the page gives none, no element shows whether it is linked */
  host?: ToolHost;
  item: Item;
  text: string;
  up: (() => void) | undefined;
  /* the element marked, and marking one: n. and its key, as the map names it */
  picked: string;
  pick: (element: string) => void;
  /* opens the context menu of an element at a point of the page; false where it has nothing to offer */
  menu: (key: string, x: number, y: number) => boolean;
  /* adds a point, as the button under the table does; none where the data cannot be changed */
  add?: () => void;
}): VNode => {
  const [search, find] = useState('');
  const { document, stale } = documentOf(item, text);
  /* what the symbols stand for comes once library-mil-sym is loaded, and the table is drawn again with it */
  const [, named] = useState(0);
  useEffect(() => {
    let gone = false;
    void drawSymbols(allOf(document.elements)).then(came => {
      if (came && !gone) named(count => count + 1);
    });
    return () => {
      gone = true;
    };
  }, [document]);
  const looked = search.trim().toLowerCase();
  const all = allOf(document.elements);
  const found = looked ? all.filter(element => said(element).includes(looked)) : all;
  return (
    <div class="tool nvg">
      <Side>
        <Search value={search} find={find} label="Search these elements" />
      </Side>
      <LevelHead up={up} />
      {stale ? (
        <p class="nvg-stale" role="status">
          The text is not well-formed XML at line {stale.line}, column {stale.column}: {stale.message} This shows the
          elements as they were last read.
        </p>
      ) : (
        ''
      )}
      <div class={'scroll' + (stale ? ' stale' : '')}>
        <table class="grid kg-sheet" id="nvg-elements">
          <thead>
            <tr>
              <th>Type</th>
              <th>Key</th>
              <th>Label</th>
              <th>Symbol</th>
              <th>Stands for</th>
              <th>Standard</th>
              <th>Line</th>
            </tr>
          </thead>
          <tbody>
            {found.map(element => (
              <tr
                key={element.key}
                class={'clk' + (picked === `${ELEMENT}${element.key}` ? ' on' : '')}
                data-el={`${ELEMENT}${element.key}`}
                data-item={element.uri}
                onClick={() => pick(`${ELEMENT}${element.key}`)}
                onContextMenu={event => {
                  if (!menu(element.key, event.clientX, event.clientY)) return;
                  event.preventDefault();
                  pick(`${ELEMENT}${element.key}`);
                }}
              >
                <td>{element.type}</td>
                <td class="ttl">
                  {host ? (
                    <ItemLabel host={host} item={item} linkKey={element.key.replace(/#\d+$/, '')} name={element.key} />
                  ) : (
                    element.key
                  )}
                </td>
                <td>{element.label ?? element.content ?? ''}</td>
                <td>{element.symbol ? `${element.symbol.scheme}:${element.symbol.code}` : ''}</td>
                <td>{symbolNameOf(element) ?? ''}</td>
                <td>{standardOf(element)}</td>
                <td class="num">{element.line}</td>
              </tr>
            ))}
          </tbody>
          {add ? (
            <tfoot>
              <tr class="km-new">
                <td colSpan={7}>
                  <button id="nvg-new" onClick={add}>
                    {ico('plus')}
                    New
                  </button>
                </td>
              </tr>
            </tfoot>
          ) : (
            ''
          )}
        </table>
        {all.length ? '' : <p class="nvg-none">This overlay has no elements yet.</p>}
      </div>
    </div>
  );
};
