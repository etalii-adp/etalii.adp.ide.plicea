/* What the tool says of itself to both sides (src/core/platform/kind.ts, ToolShared): gathered by tools.mjs. A system tool
   of the IDE (src/core/loader/system.ts, IDE_TOOLS): it has no kind, so it cannot be placed in the hierarchy, and it
   cannot be taken away. The symbols of the IDE (ToolHost.symbols, HostSymbols): the icon set and how an icon is drawn
   (client/icons.ts, client/icon.tsx), the icon of a command of a menu (client/menu-icons.ts), the icon picker
   (client/picker.tsx), the colours an icon is drawn in (colours.ts), and the icons per domain that the catalogue
   offers the picker (service/). A tool draws an icon with what client/public.ts gives, and an item's icon through
   host.symbols. */
import type { ToolPlace, ToolShared } from '../../../../core/platform/kind';

/* where it runs (src/core/platform/kind.ts, ToolPlace) */
export const runsOn = ['web', 'local'] as const satisfies readonly ToolPlace[];

export const tool = {
  system: true,
  runsOn,
} satisfies ToolShared;
