/* What the library of the dependencies offers the pages of the tools made of it: the diagram, as the way Dependencies
   that a tool adds to the items it was added to. */
import { later, type Tool } from '../../../../../core/client/common/tool/kit';
import type { DependenciesLanguage } from '../language';

/** The diagram for a language. It is loaded, with the language, the first time an item is shown so. */
export const dependenciesView = (language: () => Promise<{ readonly language: DependenciesLanguage }>): Tool =>
  later(() =>
    Promise.all([import('./opened.tsx'), language()]).then(([opened, of]) => ({
      view: opened.dependenciesTool(of.language),
    })),
  );
