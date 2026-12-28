/* What the form of a user looks like: what its file and the program say of it, in sections, each a line per fact. It
   shows; what changes a user is in the Properties and in the menus. */
import type { VNode } from 'preact';
import { viewWith, type Section } from './opened';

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

/* the tool, drawn with this template */
export const view = viewWith({ UserForm });
