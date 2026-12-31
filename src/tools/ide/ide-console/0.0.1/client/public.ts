/* What a tool's page writes to the Console tool window with. What its service writes (../public.ts) is shown as it comes:
   the page says only that it starts something, so that the tab shows at once and can do it again, and what it was
   refused with before its service began. What no service writes, as what a debugger tells, the page writes itself. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { hearItem } from './hearing';
import { answered, begin, end, showLast, write } from './outputs';

export { hearItem } from './hearing';

/** What is done to an item, as its service names it (key), what that is called in the tab, and how it is done again. */
export interface Started {
  readonly key: string;
  readonly label: string;
  readonly again?: () => void;
}
/** What a page says of what it started once its service answered: why that was refused, or that it is done with the last
    of what it said. Either is written only where the service began no output of its own, as where there was nothing to
    build. */
export interface Awaited {
  refused: (why: string) => void;
  done: (said: string) => void;
}
/** Shows the tab of something this page is about to have its service do; type is the tool the service is of, as
    adp/code-dotnet-project. */
export function startOutput(host: ToolHost, item: Item, type: string, started: Started): Awaited {
  hearItem(host, item, type);
  const tab = begin(item, started.key, started.label, { again: started.again });
  return {
    refused: why => {
      answered(tab, why, 'refused');
    },
    done: said => {
      answered(tab, said, 'ended');
    },
  };
}

/** An output the page writes itself. */
export interface Writing {
  write: (text: string, err?: boolean) => void;
  ended: (code?: number) => void;
}
/** Opens the tab of an output the page writes itself; the window is left as it is where that is quiet. */
export function openOutput(
  item: Pick<Item, 'id' | 'name'>,
  { key, label, ...does }: Started & { readonly stop?: () => void; readonly quiet?: boolean },
): Writing {
  const tab = begin(item, key, label, does);
  return {
    write: (text, err) => {
      write(tab, text, err);
    },
    ended: code => {
      end(tab, 'ended', code);
    },
  };
}
/** Shows the console at what was written of an item last. */
export const showOutput = (item: Pick<Item, 'id'> | string, key?: string): boolean =>
  showLast(typeof item === 'string' ? item : item.id, key);
