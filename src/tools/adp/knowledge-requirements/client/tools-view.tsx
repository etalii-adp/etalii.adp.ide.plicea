/* What the designer of hierarchical requirements looks like: a table in which each requirement is under the one it
   belongs to. */
import type { VNode } from 'preact';
import type { Requirement, RequirementsDocument } from '../tools-document';
import { Leads, Nothing, type DeepReadonly, type Shown } from '../../../../client/common/tool/kit';

/* how a state and a priority show */
const STATE = { Draft: 'wait', Approved: 'c-blue', Implemented: 'c-teal', Verified: 'ok' } as const;
const PRIORITY = { Must: 'c-red', Should: 'c-orange', Could: 'c-muted' } as const;

/* every requirement with where it is: its path, and how deep */
type Row = { requirement: DeepReadonly<Requirement>; path: string; depth: number };
const rowsOf = (list: DeepReadonly<Requirement[]>, under = '', depth = 0): Row[] =>
  list.flatMap((requirement, i) => {
    const path = under ? `${under}.${i}` : String(i);
    return [{ requirement, path, depth }, ...rowsOf(requirement.children ?? [], path, depth + 1)];
  });

export const Requirements = ({ host, doc, picked, pick, named, open }: Shown<RequirementsDocument>): VNode => {
  const rows = rowsOf(doc?.requirements ?? []);
  if (!rows.length)
    return <Nothing says="No requirements yet. A goal is the first one to write down: the Toolbox adds one." />;
  return (
    <div class="tool">
      <div class="scroll">
        <table class="grid km-reqs">
          <thead>
            <tr>
              <th>Id</th>
              <th>Requirement</th>
              <th>Priority</th>
              <th>State</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ requirement, path, depth }) => (
              <tr
                key={path}
                class={'clk' + (picked === path ? ' on' : '') + (depth ? '' : ' goal')}
                data-el={path}
                onClick={() => pick(path)}
              >
                <td class="mono">{requirement.id}</td>
                <td class="ttl" title={requirement.text ?? undefined}>
                  <span class="km-in" style={`--d:${depth}`}>
                    {requirement.title}
                  </span>
                  <Leads host={host} to={named(requirement.link)} open={open} short />
                </td>
                <td>
                  {requirement.priority ? (
                    <span class={'pill ' + PRIORITY[requirement.priority]}>{requirement.priority}</span>
                  ) : (
                    ''
                  )}
                </td>
                <td>
                  <span class={'pill ' + STATE[requirement.state ?? 'Draft']}>{requirement.state ?? 'Draft'}</span>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
};

/* the small picture of the tool on the card of an item on a canvas, drawn in the card's own strokes */
export const Thumb = () => <path d="M4 5h70M20 14h120M36 23h100M36 32h80M20 40h60" />;
