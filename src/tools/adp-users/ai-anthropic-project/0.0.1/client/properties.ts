/* What the Properties show of a Claude project item beside what they show of every item: the project it shows, chosen
   from the projects of the source the tool's settings choose (FR-011), and written into its file by its id with its
   name (FR-009, FR-012). An empty choice chooses none, and the viewer shows nothing until one is chosen. A project the
   source does not offer stays as the file says it, so that a file made elsewhere keeps its choice. */
import {
  sought,
  type Choice,
  type Item,
  type PropGroup,
  type ToolHost,
} from '../../../../../core/client/common/tool/kit';
import { chosenOf, withChosen } from '../document';
import { projectsOffered } from './live';
import { nonEmpty } from '../../../../../core/platform/present';

/* the text of an item's file as the page has it, or undefined while it is read */
const textOf = (host: ToolHost, item: Item): string | undefined => {
  const doc = host.hierarchy.doc<unknown>(item);
  return typeof doc === 'string' ? doc : undefined;
};

/** Writes another project into an item's file as one command, which Undo takes back. */
export function choose(host: ToolHost, item: Item, id: string, name?: string): void {
  const text = textOf(host, item);
  if (text === undefined) {
    host.problems.failed(item, 'The file is not read yet. Try again in a moment.');
    return;
  }
  const trimmed = id.trim();
  if (/[\r\n]/.test(trimmed)) {
    host.problems.failed(item, 'A project id is one line.');
    return;
  }
  const chosen = trimmed ? { id: trimmed, name: nonEmpty(name?.trim()) ?? trimmed } : null;
  const doc = withChosen(text, chosen);
  if (doc === text) {
    return;
  }
  void host.shell.editSeveral(() => [{ item, doc }], chosen ? `Choose project ${chosen.name}` : 'Clear project');
}

export const properties = (item: Item, host: ToolHost): PropGroup | false => {
  const text = textOf(host, item);
  if (text === undefined) {
    return false;
  }
  const chosen = chosenOf(text);
  const locked = !!(host.hierarchy.lockedWhy(item) ?? host.hierarchy.unwritable(item));
  const projects = projectsOffered(host, item) ?? [];
  const options: Choice[] = [['', 'None'], ...projects.map(one => [one.id, one.name] as Choice)];
  if (chosen && !projects.some(one => one.id === chosen.id)) {
    options.push([chosen.id, chosen.name]);
  }
  const nameOf = (id: string): string | undefined => projects.find(one => one.id === id)?.name;
  return [
    'Claude project',
    [
      [
        'Project',
        sought(
          chosen?.id ?? '',
          options,
          id => {
            choose(host, item, id, nameOf(id));
          },
          locked,
          'Search projects',
        ),
      ],
      ...(chosen ? [['Id', chosen.id] as [string, string]] : []),
    ],
  ];
};
