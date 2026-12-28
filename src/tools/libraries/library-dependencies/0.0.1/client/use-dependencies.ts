/* What the canvas of the dependencies of a program does. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import type { DependenciesLanguage } from '../language';
import type { DependenciesView } from './program-sheet';
import { useDependenciesState } from './use-dependencies/dependencies-state';
import { useDependenciesView } from './use-dependencies/dependencies-view';

/** The view of the dependencies of an item, for as long as it shows. */
export function useDependencies({
  item,
  host,
  language,
}: {
  item: Item;
  host: ToolHost;
  language: DependenciesLanguage;
}): DependenciesView {
  const dependenciesState = useDependenciesState({ language, item, host });
  const { view } = useDependenciesView({ host, item, language }, dependenciesState);
  return view;
}
