/* What the dialogs of the Tool builder work out: the tool that is copied and the icons that are found. */

import { type Dispatch, type StateUpdater, useEffect, useState } from 'preact/hooks';
import type { FoundIcons } from '../format/work';
import type { BuilderPage } from './screens/page';
export const saysOf = (found: FoundIcons | undefined): string => {
  if (!found) {
    return 'Looking';
  }
  if (!found.icons.length) {
    return 'No icon shows that.';
  }
  return found.more ? `${found.more} more: say what you look for.` : '';
};

type Set<T> = Dispatch<StateUpdater<T>>;

/** The tool that is typed in to be copied, and what is known of it. */
export function useCopyForm(p: BuilderPage): {
  tool: string;
  setTool: Set<string>;
  known: BuilderPage['tools'][number] | undefined;
} {
  const [tool, setTool] = useState('');
  return { tool, setTool, known: p.tools.find(one => one.tool === tool) };
}

/** The words icons are looked for by, and the icons found by the newest of them. */
export function useIcons(p: BuilderPage): { words: string; setWords: Set<string>; found: FoundIcons | undefined } {
  const [words, setWords] = useState('');
  const [found, setFound] = useState<FoundIcons | undefined>();
  useEffect(() => {
    let latest = true;
    void p.icons(words).then(icons => {
      if (latest) {
        setFound(icons);
      }
    });
    return () => {
      latest = false;
    };
  }, [words]);
  return { words, setWords, found };
}
