/* What the page of the Tool builder asks its service, and the agent too: how the tool stands, what its code can call,
   its files, and the code checked, tested, tried out, built and loaded. The agent has every one of them but the trust,
   which a person alone gives. */
import type { ToolCall, ToolCalls } from '../../../../../../core/platform/service/tool-call';
import { change_file, list_files, read_files, remove_files, write_files } from './files';
import { copy_tool, new_version, start_code } from './making';
import { find_api, find_icons, guide, list_sources, list_tools, read_source } from './reading';
import { build, check, load, run_tests, state, trust, try_out, unload } from './running';

const all = {
  state,
  guide,
  find_api,
  find_icons,
  list_tools,
  list_sources,
  read_source,
  start_code,
  copy_tool,
  new_version,
  list_files,
  read_files,
  write_files,
  change_file,
  remove_files,
  check,
  run_tests,
  try_out,
  build,
  load,
  unload,
  trust,
};
export const calls: ToolCalls = all satisfies Readonly<Record<string, ToolCall<never, never> | object>>;
