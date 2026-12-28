/* What a setting is worth, by its levels, and what follows when one changes. */
import type { KindName } from '../../../../../platform/shapes';
import { LEVELS, type LevelName, PAGES, type Setting } from './setting';
import { entrySecretOf, parsed, settings, toolOf, toolSettings } from './tool-rows';
import { FIXED, TOOL_KEY, TOOL_SETTING_KEY, TOOL_VERSIONS, TOOL_VERSION_KEY, UPDATE_EVERY } from '../layered';
import {
  AGENT_CONNECTION,
  CANVAS_ADDS,
  CANVAS_LEFT_DRAG,
  CANVAS_MOVE_BUTTON,
  CANVAS_WHEEL,
  TOOL_OWN_PREFIX,
  TOOL_SECRET_PREFIX,
  levelledSettingOf,
  levelledValueRefused,
  settableAt,
} from '../../../../../storage/rules';
import { openedProject, pageStorage, projectIfOpen } from '../../storage';
import { personal } from '../../../../../storage';
import { present } from '../../../../../platform/present';
import { drop } from '../../../../../platform/drop';
import type { Personal } from '../../../../../storage/local';
import { layerPrefs } from '../../../prefs';
import { type Command, applyKeymap } from '../../../keys/default-keys';
import { applyGestures } from '../../../tool/kit/controls/gestures';
import { keepOut, switchOff } from '../../kinds';
import { switchToolsOff } from '../../../../../loader/client/shown';
import { pageChanged, state, toolChanged } from '../../state';
import { updateEvery } from '../../app/app-updates';
import { pagePortal, portalIfSaid } from '../../window/portal';
import { closeDocumentsOf } from '../../documents/documents-closing';
import { ignored } from '../../../../../log';

/* the keys of the secrets a level holds that begin so, as the secrets of the entries of a list (entrySecretOf) */
export const secretsHeldAt = (level: LevelName, prefix: string): readonly string[] =>
  secretsAt(level).filter(key => key.startsWith(prefix));
/* the pages of the dialog the tools' own settings add, in the order of the tools */
export const toolPages = (): string[] => [
  ...new Set(
    toolSettings()
      .map(setting => setting.page)
      .filter(page => page !== PAGES.tools),
  ),
];
/* what holds of a setting a tool has of its own; undefined where the tool has no such setting */
export function toolSetting(kind: string, key: string): string | boolean | undefined {
  const setting =
    settingOf(`${TOOL_SETTING_KEY}${kind}.${key}`) ??
    settingOf(`${TOOL_OWN_PREFIX}${kind}.${key}`) ??
    settingOf(`${TOOL_SECRET_PREFIX}${kind}.${key}`);
  return setting ? resolved(setting).value : undefined;
}
/* What holds of the settings the tools have of their own, by the key each is kept by, worked out at once for whoever
   reads many of them. */
export const toolSettingsHeld = (): ReadonlyMap<string, string | boolean> =>
  new Map(
    toolSettings()
      .filter(setting => setting.kind !== 'secret')
      .map(setting => [setting.key, resolved(setting).value]),
  );
/* The key a tool's own setting has among the tool's, of the key it is kept by; undefined for a setting of another tool,
   one of no tool, and a secret, which is never read back. */
export const ownKeyOf = (tool: string, key: string): string | undefined =>
  [TOOL_SETTING_KEY, TOOL_OWN_PREFIX]
    .map(prefix => `${prefix}${tool}.`)
    .flatMap(prefix => (key.startsWith(prefix) ? [key.slice(prefix.length)] : []))[0];
/* what the tools' own settings held when they were last put in place, so that a tool is drawn again once one changed */
let toolSettingsWere = '';
export const settingOf = (key: string): Setting | undefined =>
  settings().find(one => one.key === key) ?? entrySecretOf(key);
/* the version of the tool of a kind that holds: what the most specific level says, or Latest */
export function toolVersion(kind: string): string {
  const setting = settingOf(TOOL_VERSION_KEY + kind);
  return setting ? String(resolved(setting).value) : TOOL_VERSIONS[0][0];
}

/* what a level sets of a setting, or undefined where it sets nothing */
export function valueAt(level: LevelName, setting: Setting): string | boolean | undefined {
  /* a setting of the agent's is passed over where it cannot be set, as in a project's file, or is no value of it */
  if (!settableAt(setting.key, level)) {
    return undefined;
  }
  if (setting.kind === 'secret') {
    return secretsAt(level).includes(setting.key) || undefined;
  }
  const value = ownValueAt(level, setting);
  return value !== undefined && levelledValueRefused(setting.key, value) ? undefined : value;
}
/* the secrets a level holds, by their keys alone: the host instance's and the person's, as the program keeps them */
const secretsAt = (level: LevelName): readonly string[] =>
  level === 'host' || level === 'user' ? (projectIfOpen()?.layers.secrets[level] ?? []) : [];
/* what a level's own file or the person's own settings say of a setting, whether or not it holds there */
export function ownValueAt(level: LevelName, setting: Setting): string | boolean | undefined {
  if (level === 'user') {
    if (setting.own) {
      return personal.get()[setting.own] ?? undefined;
    }
    const text = personal.get().values?.[setting.key];
    return text === undefined ? undefined : parsed(text);
  }
  const text = projectIfOpen()?.layers[level].values[setting.key];
  return text === undefined ? undefined : parsed(text);
}
/* what holds of the agent's connection: 'api', 'acp' or nothing */
export const agentConnection = (): string =>
  String(resolved(present(settingOf(AGENT_CONNECTION), 'settingOf(AGENT_CONNECTION)')).value);
/* why a secret cannot be written at a level, where it cannot: by a storage that keeps none, as in the online version */
export const secretsLockedWhy = (): string => projectIfOpen()?.layers.secrets.locked ?? 'No project is open.';

/* what holds of a setting, and the level that says so; the default where no level does */
export function resolved(setting: Setting): { value: string | boolean; from: LevelName | 'default' } {
  for (const level of [...LEVELS].reverse()) {
    const value = valueAt(level, setting);
    if (value !== undefined) {
      return { value, from: level };
    }
  }
  return { value: setting.fallback, from: 'default' };
}

/* why a level cannot be written here, where it cannot */
export function lockedWhy(level: LevelName): string {
  if (level === 'user') {
    return '';
  }
  return projectIfOpen()?.layers[level].locked ?? 'No project is open.';
}
/* where a level is kept, in words */
export function whereOf(level: LevelName): string {
  if (level === 'user') {
    return 'your profile, kept with your account where you are signed in, and in this browser';
  }
  return projectIfOpen()?.layers[level].where ?? '';
}

/* sets a setting at a level, or takes it away from there where value is undefined */
export async function setAt(level: LevelName, setting: Setting, value: string | boolean | undefined): Promise<void> {
  /* the agent's settings and the places of tools have no value that is empty: an empty one is taken away (FR-027) */
  if (levelledSettingOf(setting.key) && value === '') {
    value = undefined;
  }
  if (setting.kind === 'secret') {
    if (level !== 'host' && level !== 'user') {
      throw new Error('A secret is kept for you or for the host instance.');
    }
    await openedProject().layers.setSecret(level, setting.key, typeof value === 'string' ? value : '');
    return;
  }
  if (level === 'user') {
    if (setting.own) {
      personal.set({ [setting.own]: value === '' && setting.own === 'theme' ? null : value });
    } else {
      const values = { ...personal.get().values };
      if (value === undefined) {
        drop(values, setting.key);
      } else {
        values[setting.key] = JSON.stringify(value);
      }
      personal.set({ values });
    }
    applyLayered();
    return;
  }
  const kept = openedProject().layers.set(level, setting.key, value);
  applyLayered();
  await kept;
}

/* what the levels other than the person's own set of the person's other settings, as the look of the page takes them */
function ownOf(levels: readonly LevelName[]): Personal {
  const prefs: Record<string, unknown> = {};
  for (const setting of FIXED) {
    for (const level of levels) {
      const value = valueAt(level, setting);
      if (setting.own && value !== undefined) {
        prefs[setting.own] = setting.own === 'theme' && value === '' ? null : value;
      }
    }
  }
  return prefs;
}

/* puts what holds in place: the look of the page, the keys of the commands, and whether moving is animated */
export function applyLayered(): void {
  for (const heard of settingsHeard) {
    heard();
  }
  layerPrefs(ownOf(['host']), ownOf(['workspace', 'project']));
  const keys: Partial<Record<Command, string>> = {};
  for (const setting of FIXED) {
    if (setting.kind === 'key') {
      const { value } = resolved(setting);
      keys[setting.key.slice('keymap.'.length) as Command] = typeof value === 'string' ? value : '';
    }
  }
  applyKeymap(keys);
  /* what the mouse does on every canvas */
  applyGestures({
    leftDrag: resolved(present(settingOf(CANVAS_LEFT_DRAG), 'settingOf(CANVAS_LEFT_DRAG)')).value,
    moveButton: resolved(present(settingOf(CANVAS_MOVE_BUTTON), 'settingOf(CANVAS_MOVE_BUTTON)')).value,
    wheel: resolved(present(settingOf(CANVAS_WHEEL), 'settingOf(CANVAS_WHEEL)')).value,
    adds: resolved(present(settingOf(CANVAS_ADDS), 'settingOf(CANVAS_ADDS)')).value,
  });
  /* the tools that are switched off, as the levels say and as the program says it runs none of (a tool taken out of
     the folder of Plicea's own tools, or one that cannot run without such a tool); the documents that use one that
     goes now are closed first, and what shows is drawn again where that changed */
  const toolsOff = new Set((projectIfOpen()?.layers.toolsOff ?? []).map(one => one.tool));
  const off = new Set<KindName>([
    ...settings()
      .filter(setting => setting.key.startsWith(TOOL_KEY) && resolved(setting).value === false)
      .map(setting => setting.key.slice(TOOL_KEY.length) as KindName),
    ...Object.values(pageStorage().catalogue.kinds)
      .filter(kind => toolsOff.has(toolOf(kind.type ?? '')))
      .map(kind => kind.name),
  ]);
  /* the versions of tools the project runs that the page did not come with */
  const running = (projectIfOpen()?.layers.toolVersions ?? []).filter(one => one.loaded && one.location);
  closeWhatGoes(off, toolsOff, running);
  const notHere = new Set((projectIfOpen()?.layers.toolsOff ?? []).filter(one => one.notHere).map(one => one.tool));
  const keptOut = keepOut(
    new Set(
      Object.values(pageStorage().catalogue.kinds)
        .filter(kind => notHere.has(toolOf(kind.type ?? '')))
        .map(kind => kind.name),
    ),
  );
  const kindsChanged = switchOff(off) || keptOut;
  if (switchToolsOff(toolsOff) || kindsChanged) {
    pageChanged();
  }
  /* the dots of the grid on every canvas and diagram, which the page's styles leave out where they are switched off */
  document.documentElement.classList.toggle(
    'no-grid',
    resolved(present(settingOf('appearance.grid'), "settingOf('appearance.grid')")).value === false,
  );
  updateEvery(Number(resolved(present(settingOf(UPDATE_EVERY), 'settingOf(UPDATE_EVERY)')).value));
  const toolSettingsAre = JSON.stringify(toolSettings().map(setting => resolved(setting).value));
  if (toolSettingsAre !== toolSettingsWere) {
    if (toolSettingsWere) {
      toolChanged();
    }
    toolSettingsWere = toolSettingsAre;
  }
  /* the versions of tools the project runs that the page did not come with: taken in, and what shows drawn again */
  void portalIfSaid()
    ?.loadTools?.(running)
    .then(async changed => {
      if (!changed) {
        return;
      }
      /* a tool that was added or taken away while the program runs is a kind more or less: the catalogue is read again */
      await pageStorage().catalogue.load().catch(ignored('ide/apply-layered'));
      toolChanged();
      pageChanged();
    });
  const animate = resolved(present(settingOf('appearance.animate'), "settingOf('appearance.animate')"));
  if (animate.from !== 'default') {
    state.animated = animate.value === true;
  }
}
/* what the page let go of last: the kinds switched off, the tools the program runs none of, and the version of each
   tool that runs in place of the one the page came with; nothing before the first time, when nothing was open yet */
let wentBefore:
  { kinds: ReadonlySet<string>; tools: ReadonlySet<string>; ran: ReadonlyMap<string, string> } | undefined;
/* Closes the documents that use a tool the page lets go of now, before it does: a kind switched off, a tool the
   program runs none of any more, or a tool another version of which runs now (Peter, 2026-12-21). A document uses a
   tool where its kind is the tool's, or where it shows in a way the tool adds to its kind (the Tests of xUnit). */
function closeWhatGoes(
  kinds: ReadonlySet<string>,
  tools: ReadonlySet<string>,
  running: ReadonlyArray<{ tool: string; version: string; hash?: string | undefined }>,
): void {
  const ran = new Map(running.map(one => [one.tool, `${one.version}#${one.hash ?? ''}`]));
  const before = wentBefore;
  wentBefore = { kinds, tools, ran };
  if (!before) {
    return;
  }
  const goingKinds = new Set([...kinds].filter(kind => !before.kinds.has(kind)));
  const goingTools = new Set([
    ...[...tools].filter(tool => !before.tools.has(tool)),
    ...[...new Set([...before.ran.keys(), ...ran.keys()])].filter(tool => before.ran.get(tool) !== ran.get(tool)),
  ]);
  if (!goingKinds.size && !goingTools.size) {
    return;
  }
  closeDocumentsOf((item, way) => {
    if (item.pseudo) {
      return false;
    }
    if (goingKinds.has(item.kind) || goingTools.has(toolOf(pageStorage().catalogue.kind(item.kind).type ?? ''))) {
      return true;
    }
    const adder = way ? pagePortal().views.addedByOf?.(item.kind, way, item) : undefined;
    return !!adder && goingTools.has(adder);
  });
}

/* tells listener of every change the storage tells of the levels and the tools of the open project, as Reload of
   Settings > Tools brings (a tool added or taken out while the program runs); answers how to stop */
export const onLayersChanged = (listener: () => void): (() => void) =>
  projectIfOpen()?.layers.onChanged(listener) ?? (() => undefined);
/* tells listener of every change of the settings that hold for the open project: of a level of the project, and of
   the person's own; answers how to stop */
const settingsHeard = new Set<() => void>();
export const onSettingsChanged = (listener: () => void): (() => void) => {
  settingsHeard.add(listener);
  return () => void settingsHeard.delete(listener);
};
/* from the moment a project is open: what holds is in place, and follows every change of a level */
let following: (() => void) | null = null;
/* Follows the layers of the opened project, so that a change of a layer changes what the IDE shows. */
export function followLayers(): void {
  wentBefore = undefined;
  following?.();
  following = openedProject().layers.onChanged(applyLayered);
  if (!followsOwn) {
    personal.onTaken(applyLayered);
  }
  followsOwn = true;
  applyLayered();
}
let followsOwn = false;
