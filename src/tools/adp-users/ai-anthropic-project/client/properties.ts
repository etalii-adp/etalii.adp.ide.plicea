/* What the Properties show of a Claude project item beside what they show of every item: the project it shows, by its
   id, which is written into its file. An empty one chooses none, and the viewer shows nothing until one is chosen. */
import { typed, type Item, type PropGroup, type ToolHost } from '../../../../core/client/common/tool/kit';
import { chosenOf, withChosen } from '../document';

/* the text of an item's file as the page has it, or undefined while it is read */
const textOf = (host: ToolHost, item: Item): string | undefined => {
  const doc = host.hierarchy.doc<unknown>(item);
  return typeof doc === 'string' ? doc : undefined;
};

/** Writes another project into an item's file as one command, which Undo takes back. */
export function choose(host: ToolHost, item: Item, id: string, name?: string): void {
  const text = textOf(host, item);
  if (text === undefined) return host.problems.failed(item, 'The file is not read yet. Try again in a moment.');
  const trimmed = id.trim();
  if (/[\r\n]/.test(trimmed)) return host.problems.failed(item, 'A project id is one line.');
  const chosen = trimmed ? { id: trimmed, name: name?.trim() || trimmed } : null;
  const doc = withChosen(text, chosen);
  if (doc === text) return;
  void host.shell.editSeveral(() => [{ item, doc }], chosen ? `Choose project ${chosen.name}` : 'Clear project');
}

export const properties = (item: Item, host: ToolHost): PropGroup | false => {
  const text = textOf(host, item);
  if (text === undefined) return false;
  const chosen = chosenOf(text);
  const locked = !!(host.hierarchy.lockedWhy(item) ?? host.hierarchy.unwritable(item));
  return [
    'Claude project',
    [
      ['Project', typed(chosen?.id ?? '', value => choose(host, item, value), locked)],
      ...(chosen && chosen.name !== chosen.id ? [['Name', chosen.name] as [string, string]] : []),
    ],
  ];
};
