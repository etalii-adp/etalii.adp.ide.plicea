/* The files a folder has beside its elements, as the text they hold: the settings of the folder, what a person set for
   themselves, and any other file that nothing was written of yet. */
import type { MessageInitShape } from '@bufbuild/protobuf';
import type { FileTextSchema } from '../../../gen/adp/storage/v1/content_pb';
import { ViewMode } from '../../../gen/adp/storage/v1/levels_pb';
import type { Item } from '../../../gen/adp/storage/v1/solution_pb';
import { SETTINGS_FILE, USER_SETTINGS_FILE } from '../../../rules';
import type { ProjectState, World } from './core';
import { childrenOf, exampleOf, kindOf, levelOf, showsAll, viewOf } from './project';

/* the text of a folder's .adp file, or of its .user.adp file */
export function settingsText(world: World, state: ProjectState, owner: Item, user: boolean): string {
  const children = childrenOf(state, owner);
  return user
    ? `# Your personal overrides for ${owner.name}. Ignored by git, so they stay on this computer.\nview: ${viewOf(state, owner) === ViewMode.FILES ? 'files' : 'logical'}\nshowAllFiles: ${showsAll(state, owner)}\ncanvas:\n  layout:\n${
        children
          .slice(0, 3)
          .map((child, i) => `    ${child.id}: { x: ${i * 300 + 40}, y: ${(i % 2) * 120 + 20} }   # ${child.name}`)
          .join('\n') || '    {}'
      }`
    : `# Shared settings for ${owner.name}. Committed with the project.\nid: ${owner.id}\nname: "${owner.name}"\nkind: ${kindOf(world, owner).type}\nicon: ${owner.icon || kindOf(world, owner).icon}\nview: logical            # logical or files\nshowAllFiles: false\n${owner.link ? `link:\n  repository: "${owner.link.repository}"\n  ref: "${owner.link.ref}"\n` : ''}children:\n${children.map(child => `  - id: ${child.id}            # ${child.name}`).join('\n') || '  []'}\ncanvas:\n  layout:\n${children.map((child, i) => `    ${child.id}: { x: ${(i % 3) * 300}, y: ${Math.floor(i / 3) * 210} }`).join('\n') || '    {}'}${notesText(state, owner)}`;
}
/* the notes of a level as its .adp file holds them: the text of each as the Markdown it is */
function notesText(state: ProjectState, owner: Item): string {
  const notes = levelOf(state, owner.id)?.notes ?? [];
  return notes.length
    ? '\n  notes:\n' +
        notes
          .map(
            note =>
              `    - id: ${note.id}\n      by: "${note.author}"\n      at: ${note.addedAt}\n      colour: ${note.colour}\n      box: { x: ${note.box?.x ?? 0}, y: ${note.box?.y ?? 0}, width: ${note.box?.width ?? 0}, height: ${note.box?.height ?? 0} }\n      text: |\n${note.text
                .split('\n')
                .map(line => '        ' + line)
                .join('\n')}`,
          )
          .join('\n')
    : '';
}

/* a file of a project that nothing brought the files of: the settings of its folder, and of any other file only what
   it is of */
export function plainFile(
  world: World,
  state: ProjectState,
  owner: Item,
  path: string,
): MessageInitShape<typeof FileTextSchema> {
  const name = path.split('/').pop() ?? path;
  if (name === SETTINGS_FILE) return { text: settingsText(world, state, owner, false), holds: '' };
  if (name === USER_SETTINGS_FILE) return { text: settingsText(world, state, owner, true), holds: '' };
  return { text: `# ${path}\nitem: ${owner.id}\nname: "${owner.name}"\nkind: ${kindOf(world, owner).type}`, holds: '' };
}
/* a file as a project starts with it: what the seed gives for the projects it brought, what its example gives for a
   copy of one, and a plain one for any other project that was made here */
export const startFile = (
  world: World,
  state: ProjectState,
  owner: Item,
  path: string,
): MessageInitShape<typeof FileTextSchema> =>
  state.kept.made
    ? (exampleOf(world, state)?.file(state, owner, path, world) ?? plainFile(world, state, owner, path))
    : world.seed.file(state, owner, path, world);
