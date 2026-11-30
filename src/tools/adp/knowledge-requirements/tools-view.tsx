/* What the designer of hierarchical requirements looks like: a table in which each requirement is under the one it
   belongs to. */
import type { VNode } from 'preact';
import type { DeepReadonly } from '../../../ide/types';
import type { Shown } from '../../../ide/tools/shared';
import { Leads, Nothing, ToolBar } from '../../../ide/tools/shared.tsx';
import type { Requirement, RequirementsDocument } from './tools-document';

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

export const Requirements = ({ item, doc, picked, pick, named, open }: Shown<RequirementsDocument>): VNode => {
  const rows = rowsOf(doc?.requirements ?? []);
  if (!rows.length)
    return (
      <Nothing item={item} says="No requirements yet. A goal is the first one to write down: the Toolbox adds one." />
    );
  const verified = rows.filter(row => row.requirement.state === 'Verified').length;
  return (
    <div class="tool">
      <ToolBar item={item}>
        <span>{`${rows.length} requirements under ${doc!.requirements.length} goals · ${verified} verified`}</span>
      </ToolBar>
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
                  <Leads to={named(requirement.link)} open={open} short />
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
