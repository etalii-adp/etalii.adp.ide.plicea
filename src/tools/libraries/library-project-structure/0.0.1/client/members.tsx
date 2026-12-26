/* The members of a type in a structure, and the sketch of a pattern. */
import { type Form, stretched } from '../../../../adp-users/knowledge-scribbles/0.0.1/public';
import type { VNode } from 'preact';
import type { Figure } from '../definition';
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
import type { TypeElement } from '../document';
import type { FoundDeclaration } from './types';
import { memberLines } from '../operations';

/* one form of a figure in a box */
export const Formed = ({ form, width, height }: { form: Form; width: number; height: number }): VNode => {
  const { is, ...at } = stretched(form, width, height);
  const paint = form.is === 'line' ? 'none' : (form.paint ?? 'fill');
  const Is = is;
  return <Is class={`ns-${paint}`} {...at} />;
};

/* a figure as the Toolbox shows it */
const SKETCH = [30, 22] as const;
export const Sketch = ({ figure }: { figure: Figure }): VNode => {
  const scale = Math.min(SKETCH[0] / figure.width, SKETCH[1] / figure.height, 1);
  const [width, height] = [figure.width * scale, figure.height * scale];
  /* the bars of a sort of type, over its members, say more of it than an empty box */
  const bar = figure.holds ? height * 0.38 : 0;
  return (
    <svg
      class="ns-sketch"
      viewBox={`-1 -1 ${SKETCH[0] + 2} ${SKETCH[1] + 2}`}
      width={SKETCH[0] + 2}
      height={SKETCH[1] + 2}
      aria-hidden="true"
    >
      <g transform={`translate(${(SKETCH[0] - width) / 2} ${(SKETCH[1] - height) / 2})`}>
        {figure.forms.map(form => (
          <Formed form={form} width={width} height={height} />
        ))}
        {bar ? <path d={`M0 ${bar}h${width}`} /> : ''}
      </g>
    </svg>
  );
};
/* the letter of a sort of type, in its colour */
export const Badge = ({ form }: { form: string }): VNode => (
  <b class={`ns-badge ns-f-${form}`} aria-hidden="true">
    {form.charAt(0).toUpperCase()}
  </b>
);

/* the name of a type over its members, as UML draws a class */
export const Members = ({
  one,
  figure,
  type,
  children,
}: {
  one: DeepReadonly<TypeElement>;
  figure: Figure;
  type: FoundDeclaration | undefined;
  children: VNode;
}): VNode => {
  const abstract = type?.form === 'class' && type.modifiers.includes('abstract');
  const said = figure.holds?.said ?? (abstract ? 'abstract' : undefined);
  const members = type?.members ?? [];
  const lines = memberLines(one.height);
  const cut = members.length > lines ? Math.max(0, lines - 1) : members.length;
  return (
    <>
      <span class="ns-head">
        {said ? <em>«{said}»</em> : ''}
        <span class={'ns-name' + (abstract ? ' abstract' : '')}>{children}</span>
      </span>
      {members.length && lines > 0 ? (
        <span class="ns-members">
          {members.slice(0, cut).map(member => (
            <span>{member}</span>
          ))}
          {cut < members.length ? <span class="more">{members.length - cut} more</span> : ''}
        </span>
      ) : (
        ''
      )}
    </>
  );
};
