/* Hands the catalogue the icon set of the symbols of the IDE (etalii.adp spec 116, FR-040), with their colors; the
   modules that give the service its tools (tools-given.ts) import it. */
import { ICON_COUNT, ICONSET, GENERAL, libraryIcons } from '../../../tools/ide/ide-symbols/0.0.1/service/icon-library';
import { ICON_COLORS } from '../../../tools/ide/ide-symbols/0.0.1/colors';
import { provideSymbols } from '../../platform/kind/symbols';

provideSymbols({
  colours: ICON_COLORS,
  library: { drawings: libraryIcons, count: ICON_COUNT, groups: ICONSET, general: GENERAL.length },
});
