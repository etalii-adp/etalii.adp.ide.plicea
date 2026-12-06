/* The Settings dialog (spec 102, FR-044, research R11): what a person sets that belongs to no project and has no
   menu of its own. Its one section is "Collaboration": the signalling relays, the STUN servers and a TURN server a
   collaboration connects through, kept as the person's other settings are, in the browser or in the account. What is
   left empty is the deployment's, or else the default. */
import { h } from 'preact';
import { personal } from '../../storage';
import { DEFAULT_STUN } from '../../storage/collaborate/channel';
import { $ } from '../dom';
import { dialog, toast } from '../popups';
import { CollaborationSettings } from './settings.tsx';
import { storage } from './storage';

const RELAY = /^wss?:\/\/[^\s,]+$/;
const STUN = /^stuns?:[^\s,]+$/;
const TURN = /^turns?:[^\s,]+$/;

const linesOf = (text: string): string[] =>
  text
    .split(/\s+/)
    .map(one => one.trim())
    .filter(Boolean);

/* what the person typed, as kept, with what was no address of its kind */
export function collaborationOf(typed: {
  relays: string;
  stun: string;
  turnUrl: string;
  turnName: string;
  turnSecret: string;
}): { kept: NonNullable<ReturnType<typeof personal.get>['collaborate']> | undefined; wrong: string[] } {
  const relays = linesOf(typed.relays);
  const stun = linesOf(typed.stun);
  const turnUrl = typed.turnUrl.trim();
  const wrong = [
    ...relays.filter(one => !RELAY.test(one)),
    ...stun.filter(one => !STUN.test(one)),
    ...(turnUrl && !TURN.test(turnUrl) ? [turnUrl] : []),
  ];
  const kept = {
    relays: relays.filter(one => RELAY.test(one)),
    stun: stun.filter(one => STUN.test(one)),
    ...(turnUrl && TURN.test(turnUrl)
      ? { turn: { url: turnUrl, username: typed.turnName.trim(), credential: typed.turnSecret } }
      : {}),
  };
  return { kept: kept.relays.length || kept.stun.length || kept.turn ? kept : undefined, wrong };
}

/* opens the Settings dialog */
export function openSettings(): void {
  const now = personal.get().collaborate;
  const deployed = storage.identity.collaborateDefaults;
  dialog(
    'Settings',
    h(CollaborationSettings, {
      relays: (now?.relays ?? []).join('\n'),
      stun: (now?.stun ?? []).join('\n'),
      turnUrl: now?.turn?.url ?? '',
      turnName: now?.turn?.username ?? '',
      turnSecret: now?.turn?.credential ?? '',
      defaults: {
        relays: deployed?.relays?.length ? deployed.relays.join('\n') : 'Public Nostr relays',
        stun: (deployed?.stun?.length ? deployed.stun : DEFAULT_STUN).join('\n'),
        turn: deployed?.turn?.url ?? 'None',
      },
    }),
    'Save',
    form => {
      const read = (id: string) => $<HTMLInputElement>(id, form).value;
      const { kept, wrong } = collaborationOf({
        relays: read('#set-relays'),
        stun: read('#set-stun'),
        turnUrl: read('#set-turn'),
        turnName: read('#set-turn-name'),
        turnSecret: read('#set-turn-secret'),
      });
      personal.set({ collaborate: kept });
      if (wrong.length) toast(`Not kept, as no address of its kind: ${wrong.join(', ')}`);
    },
    'Cancel',
    undefined,
    { wide: true },
  );
}
