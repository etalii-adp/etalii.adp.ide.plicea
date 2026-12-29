/* The secrets of the agent's settings, as the program keeps them (etalii.adp spec 114): the host instance's in one file
   of the settings folder, which its administrator sets at the administration portal, and each account's in a file of
   its own beside it. Only the system account the program runs as reads them (writeKept), they are in no repository,
   no data folder and no project, and no call tells a value back: a page learns which keys are set (FR-016 to FR-020).
   What holds of every agent setting for an account and a project, its secret included, is read here for the part of
   the program that will reach the agent (FR-021). */
import { settingsNow } from '../../../platform/formerly';
import { join } from 'node:path';
import { parse, stringify } from 'yaml';
import { Refused } from '../../../storage/backend';
import { AGENT_SETTINGS, agentHolds, isSecretKey } from '../../../storage/rules';
import type { AgentLevel } from '../../../storage/rules/names-and-paths';
import { readKept, writeKept } from '../system';
import type { Account } from '../accounts';
import { textOrder } from '../../../platform/texts/order';
import { drop } from '../../../platform/drop';

/* where the secrets are kept, in the settings folder of the program */
export const HOST_SECRETS = 'host-secrets.yaml';
export const SECRETS_FOLDER = 'secrets';
export const hostSecretsFile = (settings: string): string => join(settings, HOST_SECRETS);
/* an account's id is the program's own and holds no separator; it is checked all the same, so no file is written
   outside the folder */
export function accountSecretsFile(settings: string, account: Account): string {
  if (!/^[A-Za-z0-9_-]+$/.test(account.id)) {
    throw new Refused('invalid', 'That account cannot keep secrets.');
  }
  return join(settings, SECRETS_FOLDER, `${account.id}.yaml`);
}

/* the secrets a file keeps, by key; a file that cannot be read keeps none */
export async function secretsIn(file: string): Promise<Record<string, string>> {
  const text = await readKept(file);
  if (!text) {
    return {};
  }
  let kept: unknown;
  try {
    kept = parse(text);
  } catch {
    return {};
  }
  if (!kept || typeof kept !== 'object' || Array.isArray(kept)) {
    return {};
  }
  return settingsNow(
    Object.fromEntries(
      Object.entries(kept as Record<string, unknown>).filter(
        (entry): entry is [string, string] => typeof entry[1] === 'string' && isSecretKey(entry[0]),
      ),
    ),
  );
}

/* the keys of the secrets a file keeps, never their values */
export const secretNamesIn = async (file: string): Promise<string[]> =>
  Object.keys(await secretsIn(file)).sort(textOrder);

/* sets a secret in its file, or removes it where value is empty; a key that is no secret of the agent or of a tool is
   refused */
export async function keepSecret(file: string, key: string, value: string): Promise<void> {
  if (!isSecretKey(key)) {
    throw new Refused('invalid', 'That is no secret of the agent or of a tool.');
  }
  if (/[\r\n]/.test(value)) {
    throw new Refused('invalid', 'A secret is one line.');
  }
  const secrets = await secretsIn(file);
  if (value) {
    secrets[key] = value;
  } else {
    drop(secrets, key);
  }
  const sorted = Object.fromEntries(
    Object.keys(secrets)
      .sort(textOrder)
      .map(name => [name, secrets[name]]),
  );
  await writeKept(
    file,
    `# The secrets of Plicea's agent and tool settings, kept by the program alone. Do not commit or share this file.\n${stringify(sorted)}`,
  );
}

/* an agent setting as it holds: its value and the level that sets it, or not set */
export type AgentHeld = { value: string; from: AgentLevel } | { notSet: true };

/* What holds of every agent setting for an account and a project, from the values each level sets (the JSON text of
   each, by key) and the secrets of the host instance and of the account. A level a setting may not be set at, and a
   value that is refused, set nothing; a setting no level sets is not set (FR-021, FR-024, FR-029). */
export function agentSettingsFrom(
  levels: Partial<Record<AgentLevel, Readonly<Record<string, string>>>>,
  secrets: { host: Readonly<Record<string, string>>; user: Readonly<Record<string, string>> },
): Record<string, AgentHeld> {
  const parsed = (text: string | undefined): unknown => {
    if (text === undefined) {
      return undefined;
    }
    try {
      return JSON.parse(text) as unknown;
    } catch {
      return undefined;
    }
  };
  return Object.fromEntries(
    AGENT_SETTINGS.map(setting => {
      const at: Partial<Record<AgentLevel, unknown>> = setting.secret
        ? { host: secrets.host[setting.key], user: secrets.user[setting.key] }
        : Object.fromEntries(
            (['host', 'user', 'workspace', 'project'] as const).map(level => [
              level,
              parsed(levels[level]?.[setting.key]),
            ]),
          );
      return [setting.key, agentHolds(setting.key, at) ?? { notSet: true as const }];
    }),
  );
}
