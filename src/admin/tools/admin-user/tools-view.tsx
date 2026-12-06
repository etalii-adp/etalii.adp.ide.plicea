/* What the form of a user looks like: what its file and the program say of it, in sections, each a line per fact. It
   shows; what changes a user is in the Properties and in the menus. */
import type { VNode } from 'preact';

/* a section of the form: what it is called, and its lines, each a label and what it says */
export type Section = readonly [title: string, lines: readonly (readonly [label: string, says: string, id?: string])[]];

export const UserForm = ({ sections }: { sections: readonly Section[] }): VNode => (
  <div class="tool">
    <div class="scroll">
      <div class="form">
        {sections.map(([title, lines]) => (
          <>
            <h3>{title}</h3>
            {lines.map(([label, says, id]) => (
              <div class="fl">
                <span>{label}</span>
                <span class="au-fact" id={id}>
                  {says}
                </span>
              </div>
            ))}
            {!lines.length && <p class="au-none">None.</p>}
          </>
        ))}
      </div>
    </div>
  </div>
);
