/* The build type the .NET tools build in until a person chooses another in a designer: the default of the .NET settings
   (Settings > Tools, .NET), where the solution or the project has it, else the first it has. */
import type { ToolHost } from '../../../../../core/client/common/tool/kit';
import { SETTING } from '../settings';
import { named } from '../tool';

/* The build configuration a .NET tool runs by default: the one of the setting where the solution has it, Debug
   otherwise. */
export function defaultBuildType(host: ToolHost, types?: readonly string[]): string {
  const said = host.settings.setting(named.name, SETTING.configuration);
  const chosen = typeof said === 'string' && said ? said : 'Debug';
  return !types?.length || types.includes(chosen) ? chosen : (types[0] ?? 'Debug');
}
