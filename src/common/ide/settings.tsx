/* The templates of the Settings dialog: its "Collaboration" section (spec 102, FR-044, research R11), the signalling
   relays, the STUN servers and a TURN server a collaboration connects through. An empty field leaves the default in
   place, which it shows. */
import type { VNode } from 'preact';

export interface CollaborationShown {
  relays: string;
  stun: string;
  turnUrl: string;
  turnName: string;
  turnSecret: string;
  /* what each field is where it is left empty */
  defaults: { relays: string; stun: string; turn: string };
}

export const CollaborationSettings = (shown: CollaborationShown): VNode => (
  <div class="set-section" id="set-collaborate">
    <h3>Collaboration</h3>
    <p class="set-about">
      How the pages of a shared drawing find each other. Leave a field empty for the default it shows.
    </p>
    <label for="set-relays">Signalling relays, one per line</label>
    <textarea class="in mono" id="set-relays" rows={3} placeholder={shown.defaults.relays} spellcheck={false}>
      {shown.relays}
    </textarea>
    <label for="set-stun">STUN servers, one per line</label>
    <textarea class="in mono" id="set-stun" rows={2} placeholder={shown.defaults.stun} spellcheck={false}>
      {shown.stun}
    </textarea>
    <label for="set-turn">TURN server, for networks that allow no direct connection</label>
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
      />
      <input
        class="in"
        id="set-turn-secret"
        type="password"
        value={shown.turnSecret}
        placeholder="Credential"
        aria-label="Credential at the TURN server"
        autocomplete="off"
      />
    </div>
  </div>
);
