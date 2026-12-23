/* What the library of the project structures offers the pages of the tools made of it: the canvas in its two ways, and
   the small picture of its cards. */
import { later, type Tool } from '../../../../../core/client/common/tool/kit';
import type { StructureLanguage } from '../language';

export { StructureThumb } from './thumb.tsx';

/** The canvas of a language's projects, and the same as the button Canvas of a project shows it. Both are loaded, with
    the language, the first time an item is opened, so that a page loads no tool it does not open. */
export function structureViews(language: () => Promise<{ readonly language: StructureLanguage }>): {
  readonly view: Tool;
  readonly ofProject: Tool;
} {
  let made: Promise<{ readonly view: Tool; readonly ofProject: Tool }> | undefined;
  const load = () => {
    made ??= Promise.all([import('./opened.tsx'), language()]).then(([opened, of]) =>
      opened.structureView(of.language),
    );
    /* one that could not be loaded is asked for again */
    made.catch(() => (made = undefined));
    return made;
  };
  return { view: later(load), ofProject: later(() => load().then(both => ({ view: both.ofProject }))) };
}
