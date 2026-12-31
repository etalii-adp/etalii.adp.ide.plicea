/* Debugging the program of a .NET project in the IDE: the project is built in Debug, and its program is debugged under
   netcoredbg, which its service starts (../debug-calls.ts), in the Debug tool window (ide-debug). Its breakpoints are in
   C# files, wherever they are in the project. */
import type { Item, ToolHost } from '../../../../../core/client/portal/tool/kit';
import { debugItem, debuggingAlready } from '../../../../ide/ide-debug/0.0.1/client/public';
import { dotnetOf } from './runner';

/** Builds a project in Debug and debugs its program in the IDE; type is the project's tool, as adp/code-dotnet-project. */
export async function debugProject(host: ToolHost, item: Item, type: string): Promise<void> {
  if (debuggingAlready(host, item)) {
    return;
  }
  /* the build says what it found wrong in the Problems itself */
  if (await dotnetOf(host, item, type).build('Debug')) {
    await debugItem(host, item, type, ['.cs']);
  }
}
