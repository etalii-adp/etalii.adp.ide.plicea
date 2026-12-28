/* What the shared view shows before the drawing (spec 102, FR-022, FR-036, FR-042, FR-046): the short name and Join,
   joining, and why a link cannot be joined by, each in words. */
import type { VNode } from 'preact';
import { MAX_NAME } from '../../storage/collaborate/protocol';
import type { Lack } from '../../storage/collaborate/guest/lacking';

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

/* asks whether the tools of the host that this Plicea does not have may run in this browser: nothing of them is loaded
   before the person says so */
export const RunTool = ({ lacking, several }: { lacking: readonly Lack[]; several: boolean }): VNode => {
  const one = lacking.length === 1;
  return (
    <div class="lg-step co-step" id="co-tools">
      <h2>{one ? 'Run the tool of the host?' : 'Run the tools of the host?'}</h2>
      <p>
        {several ? 'Some of what is shared is' : 'What is shared is'} made with{' '}
        {one ? 'a tool that does' : 'tools that do'} not come with Plicea:
      </p>
      <ul>
        {lacking.map(({ kind, version }) => (
          <li key={kind}>
            <b>{kind}</b>
            {version ? `, version ${version}` : ''}
          </li>
        ))}
      </ul>
      <p>
        To show it, this page gets {one ? 'the tool' : 'the tools'} from the host and runs {one ? 'its' : 'their'} code
        in your browser. That code can read and change what Plicea keeps in this browser, such as your projects and the
        access tokens it remembers. Go on only if you trust the person who gave you the link.
        {several ? ` Without ${one ? 'it' : 'them'} you see the rest.` : ''}
      </p>
      <div class="co-choices">
        <button class="btn" type="button" id="co-without">
          {several ? 'Join Without' : 'Do Not Join'}
        </button>
        <button class="btn pri" type="button" id="co-run">
          {one ? 'Run the Tool' : 'Run the Tools'}
        </button>
      </div>
    </div>
  );
};
