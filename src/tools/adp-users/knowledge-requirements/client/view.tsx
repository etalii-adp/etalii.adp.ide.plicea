/* What the designer of hierarchical requirements looks like: a table in which each requirement is under the one it
   belongs to. */
import type { VNode } from 'preact';
import type { RequirementsDocument } from '../document';
import { Leads, Nothing, type Shown } from '../../../../core/client/common/tool/kit';
import { viewWith, STATE, PRIORITY, useRequirements } from './view';

export const Requirements = (props: Shown<RequirementsDocument>): VNode => {
  const { host, picked, pick, named, open, rows } = useRequirements(props);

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

/* the tool, drawn with this template */
export const view = viewWith({ Requirements });

/* the small picture on the card of an item of it on a canvas */
export { Thumb as thumb };
