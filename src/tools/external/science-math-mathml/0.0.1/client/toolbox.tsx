/* What each entry of a sheet's Toolbox looks like (toolbox.ts says what it does): a structure drawn as the formula it
   makes, with its empty places, and a sign as itself, both by the browser's MathML. */
import type { VNode } from 'preact';
import type { ToolboxGroup } from '../../../../../core/client/common/tool/kit';
import { token, type Command } from '../../../../libraries/library-math/0.0.1/public';
import { Formula } from '../../../../libraries/library-math/0.0.1/client/public';
import { entryGroups } from './toolbox';

/* the item a command makes, as it is drawn on its entry */
const shownOf = (command: Command) => {
  const made = command.made;
  if (made.kind === 'structure') {
    return made.item();
  }
  if (made.kind === 'sign') {
    return token(made.tag, made.text);
  }
  if (made.kind === 'function') {
    return token('mi', made.text);
  }
  return token('mtext', command.shows ?? 'abc');
};

const Drawn = ({ command }: { command: Command }): VNode => (
  <span class="mm-entry">
    <Formula row={[shownOf(command)]} />
  </span>
);

/** The groups of the Toolbox, each entry with its drawing. */
export const toolboxGroups = (): readonly ToolboxGroup[] =>
  entryGroups().map(group => ({
    title: group.title,
    ...(group.folded ? { folded: true } : {}),
    entries: group.entries.map(({ command, ...entry }) => ({ ...entry, drawing: <Drawn command={command} /> })),
  }));
