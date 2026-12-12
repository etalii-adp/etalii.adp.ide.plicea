/* The "Collaboration" section of the Settings dialog (spec 102, FR-044, research R11): the signalling relays, the STUN
   servers and a TURN server a collaboration connects through. An empty field leaves the default in place, which it
   shows. The dialog itself, with its search, its pages and its levels, is drawn by src/core/client/common/settings/. */
import type { VNode } from 'preact';
import { InfoTip } from '../settings/info-tip.tsx';

export interface CollaborationShown {
  relays: string;
  stun: string;
  turnUrl: string;
  turnName: string;
  turnSecret: string;
  /* what each field is where it is left empty */
  defaults: { relays: string; stun: string; turn: string };
}

/* what the field that searches the settings finds this section by, beside the name of its page */
export const COLLABORATION_WORDS = [
  'Signalling relays',
  'Nostr',
  'STUN servers',
  'TURN server',
  'Name at the TURN server',
  'Credential at the TURN server',
  'Shared drawing',
  'Connection',
] as const;

export const CollaborationSettings = (shown: CollaborationShown): VNode => (
  <div class="set-section" id="set-collaborate">
    <label for="set-relays">Signalling relays, one per line</label>
    <textarea class="in mono" id="set-relays" rows={3} placeholder={shown.defaults.relays} spellcheck={false}>
      {shown.relays}
    </textarea>
    <label for="set-stun">STUN servers, one per line</label>
    <textarea class="in mono" id="set-stun" rows={2} placeholder={shown.defaults.stun} spellcheck={false}>
      {shown.stun}
    </textarea>
    <span class="st-label">
      <label for="set-turn">TURN server</label>
      <InfoTip
        label="TURN server"
        text="Used on networks that allow no direct connection between the pages of a shared drawing."
      />
    </span>
    <input
      class="in mono"
      id="set-turn"
      value={shown.turnUrl}
      placeholder={shown.defaults.turn}
      autocomplete="off"
      spellcheck={false}
    />
    <div class="set-pair">
      <input
        class="in"
        id="set-turn-name"
        value={shown.turnName}
        placeholder="Name"
        aria-label="Name at the TURN server"
        autocomplete="off"
        data-1p-ignore
        data-lpignore="true"
      />
      <input
        class="in"
        id="set-turn-secret"
        type="password"
        value={shown.turnSecret}
        placeholder="Credential"
        aria-label="Credential at the TURN server"
        autocomplete="new-password"
        data-1p-ignore
        data-lpignore="true"
      />
    </div>
  </div>
);
