/* Hands the page the symbols of the IDE (etalii.adp spec 116, FR-040): the one module of the page that imports the
   system tool ide-symbols, as tools-given.ts is the one that imports the tool sets. Every page's entry point imports
   it first. */
import { ico } from '../../../tools/ide/ide-symbols/0.0.1/client/icon.tsx';
import { addIcons } from '../../../tools/ide/ide-symbols/0.0.1/client/icons';
import { menuIcon } from '../../../tools/ide/ide-symbols/0.0.1/client/menu-icons';
import { IconPicker } from '../../../tools/ide/ide-symbols/0.0.1/client/picker.tsx';
import { ICON_COLOURS } from '../../../tools/ide/ide-symbols/0.0.1/colours';
import { provideIcons } from '../common/symbols';
import { provideSymbols } from '../../symbols';

provideIcons({ ico, addIcons, menuIcon, IconPicker, colours: ICON_COLOURS });
/* and the colours to the forms on disk the page reads with (src/core/disk/settings.ts) */
provideSymbols({ colours: ICON_COLOURS });
