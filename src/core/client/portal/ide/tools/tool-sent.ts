/* The tool of a kind that Plicea does not come with, as the host's page sends it to a guest who agreed to run it
   (src/core/loader/sent.ts): the package the program loaded, read from where this page loads it, and those of the tools
   it needs that Plicea does not come with either. */
import { PACKAGE_FILE, packageAddress } from '../../../../loader/loaded';
import { packageRefused, type ToolPackage } from '../../../../loader/package-said';
import { filesSent, type ToolSent } from '../../../../loader/sent';
import { toolFile } from '../../../../storage/collaborate/host/tool-files';
import { PAGE_TOOLS } from '../../../../loader/client/page-tools';

/** The packages a guest needs for the documents of a kind, the tool of the kind first; an Error with a sentence where
    Plicea comes with its tool, which is not sent. */
export async function toolsSent(kind: string, read = toolFile, tools = PAGE_TOOLS): Promise<readonly ToolSent[]> {
  const first = tools.addedOf(kind);
  if (!first) {
    throw new Error('The host does not share that.');
  }
  const sent: ToolSent[] = [];
  const names = [first];
  for (const tool of names) {
    const version = tools.addedVersion(tool);
    if (version === undefined) {
      continue;
    }
    const said = JSON.parse(await read(packageAddress(tool, version, PACKAGE_FILE))) as ToolPackage;
    const refused = packageRefused(said);
    if (refused) {
      throw new Error(refused);
    }
    const files = await Promise.all(
      filesSent(said).map(async file => [file, await read(packageAddress(tool, version, file))] as const),
    );
    sent.push({ package: said, files: Object.fromEntries(files) });
    names.push(...(said.needs ?? []).map(need => need.tool).filter(need => !names.includes(need)));
  }
  return sent;
}
