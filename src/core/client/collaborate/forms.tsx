/* What the shared view shows before the drawing (spec 102, FR-022, FR-036, FR-042, FR-046): the short name and Join,
   joining, and why a link cannot be joined by, each in words. */
import type { VNode } from 'preact';
import { MAX_NAME } from '../../storage/collaborate/protocol';

export const JoinForm = ({ name }: { name: string }): VNode => (
  <form class="lg-step co-step" id="joinForm" novalidate>
    <h2>Join a shared drawing</h2>
    <p>You are asked to draw together. Give a short name; the others see it beside your pointer.</p>
    <label htmlFor="co-name">Your name</label>
    <input class="in" id="co-name" value={name} maxLength={MAX_NAME} autocomplete="nickname" spellcheck={false} />
    <p class="lg-msg" id="co-msg" role="alert" hidden></p>
    <button class="btn pri" type="submit">
      Join
    </button>
  </form>
);

export const Joining = ({ words }: { words: string }): VNode => (
  <div class="lg-step co-step" id="co-joining">
    <p class="co-joining">{words}</p>
  </div>
);

export const CannotJoin = ({ words }: { words: string }): VNode => (
  <div class="lg-step co-step" id="co-cannot">
    <h2>This drawing cannot be opened</h2>
    <p>{words}</p>
  </div>
);
