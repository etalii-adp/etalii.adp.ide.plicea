/* NATO Vector Graphics data (etalii.adp spec 117, FR-002, FR-003, FR-012): its elements as a table, searched, each with
   its type, key, label and symbol, what the symbol stands for once library-mil-sym named it, and its standard. The text is read whenever it changed; while it is not
   well-formed XML, the last document that could be read stays shown, marked as out of date, with where the text breaks. */
import type { VNode } from 'preact';
import { LevelHead, Search, Side, type Item, type ToolHost } from '../../../../../core/client/portal/tool/kit';
import { ItemLabel } from '../../../../ide/ide-links/0.0.1/client/public';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { ELEMENT } from './shared';
import { symbolNameOf } from './map/layers';
import { standardOf, useElements } from './rows';

export const Elements = (props: {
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
  add?: (() => void) | undefined;
}): VNode => {
  const { search, find, stale, all, found, host, item, up, picked, pick, menu, add } = useElements(props);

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
        <table class="grid sheet-lines" id="nvg-elements">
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
                onClick={() => {
                  pick(`${ELEMENT}${element.key}`);
                }}
                onContextMenu={event => {
                  if (!menu(element.key, event.clientX, event.clientY)) {
                    return;
                  }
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
