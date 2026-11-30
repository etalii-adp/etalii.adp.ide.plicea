/* What the designer of a knowledge base looks like: a table with a column for each property and a row for each
   entry. */
import type { VNode } from 'preact';
import { ico } from '../../../common/icons.tsx';
import type { Shown } from '../../../ide/tools/shared';
import { Leads, Nothing, ToolBar } from '../../../ide/tools/shared.tsx';
import type { KnowledgeDocument } from './tools-document';

/* the colour a value of a property that is chosen from a few gets: the same value the same colour, wherever it is */
const COLOURS = ['blue', 'green', 'orange', 'purple', 'teal', 'yellow', 'red'];
const colourOf = (value: string): string =>
  COLOURS[[...value].reduce((sum, character) => sum + character.charCodeAt(0), 0) % COLOURS.length];

export const Knowledge = ({ item, doc, picked, pick, named, open }: Shown<KnowledgeDocument>): VNode => {
  if (!doc?.properties.length) return <Nothing item={item} says="This knowledge base has no properties yet." />;
  /* what an entry leads to is beside its title, or in a column of its own where no property is a title */
  const titled = doc.properties.some(property => property.type === 'title');
  const linked = !titled && doc.entries.some(entry => named(entry.link));
  return (
    <div class="tool">
      <ToolBar item={item}>
        <span>{`${doc.entries.length} entries, ${doc.properties.length} properties`}</span>
      </ToolBar>
      <div class="scroll">
        <table class="grid km-table">
          <thead>
            <tr>
              {doc.properties.map(property => (
                <th>{property.name}</th>
              ))}
              {linked ? <th>Leads to</th> : ''}
            </tr>
          </thead>
          <tbody>
            {doc.entries.map((entry, i) => (
              <tr
                key={i}
                class={'clk' + (picked === String(i) ? ' on' : '')}
                data-el={i}
                onClick={() => pick(String(i))}
              >
                {doc.properties.map((property, at) => {
                  const value = entry.cells[at] ?? '';
                  return (
                    <td class={property.type === 'number' ? 'num' : property.type === 'title' ? 'ttl' : undefined}>
                      {property.type === 'title' ? (
                        <>
                          <b>{value}</b>
                          <Leads to={named(entry.link)} open={open} short />
                        </>
                      ) : !value ? (
                        ''
                      ) : property.type === 'select' ? (
                        <span class={'pill c-' + colourOf(value)}>{value}</span>
                      ) : property.type === 'person' ? (
                        <>
                          {ico('user', 'c-muted')}
                          {value}
                        </>
                      ) : property.type === 'date' ? (
                        <span class="mono">{value}</span>
                      ) : (
                        value
                      )}
                    </td>
                  );
                })}
                {linked ? (
                  <td>
                    <Leads to={named(entry.link)} open={open} />
                  </td>
                ) : (
                  ''
                )}
              </tr>
            ))}
          </tbody>
        </table>
        {doc.entries.length ? '' : <div class="hint">No entries yet.</div>}
      </div>
    </div>
  );
};
