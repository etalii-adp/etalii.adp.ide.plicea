/* How an icon of the icon set is drawn: the one part of src/tools/ide/ide-symbols/0.0.1/client/icons.ts a tool draws with, apart from the ADP
   mark, which reads where the page is (pages.ts) and is the page's alone. */
import type { VNode } from 'preact';
import { ICONS } from './icons';
import { nonEmpty, present } from '../../../../../core/platform/present';

/* an icon by its name, with the classes that colour it; a name the set lacks shows as a file */
export const ico = (name: string, cls = ''): VNode => (
  <svg
    class={'i ' + cls}
    viewBox="0 0 16 16"
    aria-hidden="true"
    dangerouslySetInnerHTML={{ __html: nonEmpty(ICONS[name]) ?? present(ICONS.file, 'ICONS.file') }}
  />
);
