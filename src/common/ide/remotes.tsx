/* What the remotes of the project's repository ask (spec 106): a remote's name and its address. */
import type { VNode } from 'preact';

/* what "Add Remote…" asks */
export const AddRemoteForm = ({ name }: { name: string }): VNode => (
  <>
    <label for="rm-n">Name</label>
    <input class="in mono" id="rm-n" value={name} autocomplete="off" spellcheck={false} />
    <label for="rm-a">URL</label>
    <input
      class="in mono"
      id="rm-a"
      placeholder="https://github.com/owner/repository.git"
      autocomplete="off"
      spellcheck={false}
    />
    <p class="muted">Leave a password or a token out of the address: git asks for it when it pushes.</p>
  </>
);
