/* Which source answers a call (etalii.adp spec 119, FR-010 to FR-010d): the one the tool's settings choose for the
   person who asks, with what it needs from them. Local Claude Code projects are read only by a program on a person's
   own computer; elsewhere such a choice reads the Compliance API and says so as a warning. The online version reads no
   source at all (FR-041). A source is kept while its settings stay the same, so that what it learned is not asked
   again. */
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { SETTING } from '../../format/settings';
import { tool } from '../../tool';
import { ComplianceSource } from './compliance';
import { LocalSource } from './local-source';
import { ManagedSource } from './managed';
import { SOURCE_IDS, type Source, type SourceId } from '../../format/read';

export interface Chosen {
  readonly source: Source;
  /* a sentence for Problems where the source read is not the one the settings choose */
  readonly warning?: string;
}

/* the minutes Check every may say, and what it says where nothing is set */
export const CHECK_EVERY = ['1', '2', '5', '10'] as const;
const CHECK_EVERY_FALLBACK = 2;

const text = async (host: ToolServiceHost, key: string): Promise<string> => {
  const value = await host.setting(key);
  return typeof value === 'string' ? value.trim() : '';
};

/** The Claude Code folder a setting names, with ~ as the person's home; Claude Code's own where none is named. */
export function claudeFolderOf(said: string, home: string): string {
  const folder = said || '~/.claude';
  const whole = folder === '~' ? home : folder.replace(/^~(?=[/\\])/, home);
  return whole.replace(/\\/g, '/').replace(/(?<!\/)\/+$/, '');
}

/* the sources made so far, by who asks and what they set; held in memory only, as the sources hold their keys */
const made = new Map<string, Source>();

/** The source that answers the person who asks, made from the tool's settings for them. */
export async function sourceFor(host: ToolServiceHost): Promise<Chosen> {
  if (host.offered.online) {
    throw new Error('The online version of Plicea reads no Claude project: open it in the Plicea program.');
  }
  const said = await text(host, SETTING.source);
  let id: SourceId = (SOURCE_IDS as readonly string[]).includes(said) ? (said as SourceId) : 'local';
  let warning: string | undefined;
  if (id === 'local' && !host.offered.ownComputer) {
    id = 'compliance';
    warning =
      'Local Claude Code projects are read only by the Plicea program on your own computer, so this host instance reads the Claude Compliance API instead.';
  }
  if (id !== 'local' && !host.offered.network) {
    throw new Error('This Plicea reaches no network for its tools, so it cannot read Claude projects.');
  }
  return { source: await sourceOf(id, host), ...(warning ? { warning } : {}) };
}

async function sourceOf(id: SourceId, host: ToolServiceHost): Promise<Source> {
  const io = host.io(tool);
  if (id === 'local') {
    const folder = claudeFolderOf(await text(host, SETTING.claudeFolder), io.home);
    const command = (await text(host, SETTING.claudeCommand)) || 'claude';
    return kept([host.account, id, folder, command], () => new LocalSource(io, folder, command));
  }
  if (id === 'compliance') {
    const key = await host.secret(SETTING.complianceKey);
    if (!key) {
      throw new Error('No Compliance API access key is set: set one in the tool’s settings.');
    }
    const organization = (await text(host, SETTING.organization)) || undefined;
    const minutes = Number(await text(host, SETTING.checkEvery)) || CHECK_EVERY_FALLBACK;
    return kept(
      [host.account, id, key, organization ?? '', String(minutes)],
      () => new ComplianceSource(io.ask, key, organization, Math.max(1, minutes) * 60_000),
    );
  }
  const key = await host.secret(SETTING.apiKey);
  if (!key) {
    throw new Error('No Claude API key is set for Managed Agents: set one in the tool’s settings.');
  }
  const archived = (await host.setting(SETTING.showArchived)) === true;
  return kept([host.account, id, key, String(archived)], () => new ManagedSource(io.ask, key, archived));
}

function kept(parts: readonly string[], make: () => Source): Source {
  const sign = parts.join('\u0000');
  let source = made.get(sign);
  if (!source) {
    source = make();
    made.set(sign, source);
  }
  return source;
}
