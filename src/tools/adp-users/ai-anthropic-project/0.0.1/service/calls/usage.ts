/* The plan usage and limits a person's Claude subscription has, as Claude Code shows them (etalii.adp spec 119,
   FR-030, research R7): read from the usage endpoint Claude Code itself asks, with a claude.ai sign-in token as the
   tool's secret. Peter chose this on 2026-12-15 knowing it is not documented and may change without notice: its
   failure is the line "Usage cannot be read", never a problem. */
import type { ToolServiceHost } from '../../../../../../core/platform/service/tool-service';
import { SETTING } from '../../format/settings';
import { tool } from '../../tool';
import { askJson } from './http';
import { readOf, textOf, type NoUsage, type Usage, type Window } from '../../format/read';

export const USAGE_BETA = 'oauth-2025-04-20';

/** A window as the endpoint says it; its utilization is a percentage. */
export function windowOf(said: unknown): Window | undefined {
  const window = readOf(said);
  if (typeof window.utilization !== 'number') {
    return undefined;
  }
  const used = Math.min(1, Math.max(0, window.utilization / 100));
  const resets = textOf(window.resets_at);
  return { used, ...(resets ? { resets } : {}) };
}

/** The plan usage of the person who asks, or why it cannot be read. */
export async function usageFor(host: ToolServiceHost): Promise<Usage | NoUsage> {
  if (host.offered.online || !host.offered.network) {
    return { unread: 'Usage cannot be read here.' };
  }
  const token = await host.secret(SETTING.usageToken);
  if (!token) {
    return { unread: 'Usage cannot be read: no claude.ai sign-in token is set.' };
  }
  try {
    const said = readOf(
      await askJson(
        host.io(tool).ask,
        '/api/oauth/usage',
        { authorization: `Bearer ${token}`, 'anthropic-beta': USAGE_BETA },
        'Usage',
      ),
    );
    const fiveHour = windowOf(said.five_hour);
    const week = windowOf(said.seven_day);
    return { ...(fiveHour ? { fiveHour } : {}), ...(week ? { week } : {}), read: new Date().toISOString() };
  } catch {
    return { unread: 'Usage cannot be read.' };
  }
}
