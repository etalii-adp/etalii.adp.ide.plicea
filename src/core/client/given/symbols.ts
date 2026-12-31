/* Hands the page the symbols of the IDE (etalii.adp spec 116, FR-040): the one module of the page that imports the
   system tool ide-symbols, as tools-given.ts is the one that imports the tool sets. Every page's entry point imports
   it first. */
/* the public face itself, since a file of a tool that the page imports is lent to the tools as the page has it (scripts/tool-modules.mjs,
   heldByPlicea): so tools draw from the icon set the page adds the icon library to, and not from a copy of their own */
import { ico } from '../../../tools/ide/ide-symbols/0.0.1/client/public';
import { addIcons } from '../../../tools/ide/ide-symbols/0.0.1/client/icons';
import { menuIcon } from '../../../tools/ide/ide-symbols/0.0.1/client/menu-icons';
import { IconPicker } from '../../../tools/ide/ide-symbols/0.0.1/client/picker.tsx';
import { ICON_COLORS } from '../../../tools/ide/ide-symbols/0.0.1/colors';
import { provideIcons } from '../portal/symbols';
import { provideSymbols } from '../../platform/kind/symbols';

provideIcons({ ico, addIcons, menuIcon, IconPicker, colours: ICON_COLORS });
/* and the colors to the forms on disk the page reads with (src/core/disk/settings.ts) */
provideSymbols({ colours: ICON_COLORS });
