/* What the tool says of itself to the pages (src/core/platform/client/statement.ts, ToolClient): gathered by tools.mjs. */
import type { ToolClient } from '../../../../../core/platform/client/statement';
import type { Item, MenuEntry, ToolHost } from '../../../../../core/client/common/tool/kit';
import { shows } from './view';
import { view, thumb } from './view.tsx';
import { language } from './language';
import { properties } from './properties';
import { urlOf, urlFault } from '../document';
import { openInBrowser } from './links';

/* the context menu of a bookmark offers its website in the browser, where it names one */
const menu = (item: Item, host: ToolHost): readonly MenuEntry[] => {
  const doc = host.hierarchy.doc<unknown>(item);
  const url = typeof doc === 'string' ? urlOf(doc) : '';
  return url && !urlFault(url)
    ? [
        {
          label: 'Open in Browser',
          icon: 'globe',
          action: () => {
            openInBrowser(url);
          },
        },
      ]
    : [];
};

export const tool = { view, shows, thumb, language, properties, menu } satisfies ToolClient;
