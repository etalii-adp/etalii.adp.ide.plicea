/* Carries out what guests ask, and tells them what changed at the host. */
import { type Change, applied, changeOf, changeSince, isEmpty, mergedChange, patchOf } from '../../patch';
import type { Shared } from '../../../../platform/service/sharing';
import { ANSWER_PART, type Doing, type GuestMessage, MOST_PARTS, type RefusedCode } from '../../protocol';
import { type DocSide, FIRST_WAIT_MS, type Kept, MESSAGES, MOST_ASKING, MOST_GUESTS, MOST_WAIT_MS } from '../host-side';
import { perhaps } from '../../../../platform/present';
import type { From } from '../../wire';
import { HostLinks } from './host-links';

/** Carries out what guests ask, and tells them what changed at the host. */
export abstract class HostChanges extends HostLinks {
  /* The host changed the document, from what it was to what it is to be, as the page holds it: one step of the
     host's, written and sent. */
  hostChanged(after: unknown, label: string, doc?: string, from?: unknown): Promise<void> {
    return this.inTurn(async () => {
      const found = this.docSide(doc);
      const now = found?.side.drawing();
      if (!found || !now) {
        return;
      }
      const { form } = found.side;
      /* the change the host's page made from the document it showed, which a guest's change may have reached since:
         both are kept */
      const base = from === undefined ? now.drawing : form.sharedOf(from, now.drawing);
      const change = changeSince(now.drawing, base, form.sharedOf(after, base), form.lines);
      await this.carryOut(this.me, label, found, now.drawing, change, true);
    });
  }
  /* the host's own Undo and Redo of a document; says why where nothing is done */
  hostUndo(redo = false, doc?: string): Promise<string | undefined> {
    return this.inTurn(() => this.undoOf(this.me, redo, doc));
  }
  /* the labels of the host's own Undo and Redo of a document */
  hostLabels(doc?: string): { undo: string; redo: string } {
    return this.labelsOf(this.me.id, this.docSide(doc)?.key ?? '');
  }
  /* The drawing changed otherwise, as outside the IDE: what changed is sent, and is no step of anyone. */
  outside(before: Shared, after: Shared, doc?: string): void {
    const found = this.docSide(doc);
    if (!found) {
      return;
    }
    const { form } = found.side;
    const change = changeOf(before, after, form.lines);
    if (isEmpty(change)) {
      return;
    }
    this.stepsOf.get(found.key)?.removedOutside(change.remove);
    this.seq++;
    /* every guest is sent every change, so that its seq holds; one that does not hold the document yet leaves it */
    for (const one of this.guests()) {
      this.send(
        {
          v: 1,
          t: 'patched',
          seq: this.seq,
          by: '',
          patch: patchOf(change, 'Change', form.lines),
          ...this.labelsOf(one.id, found.key),
          ...this.ofDoc(found.key),
        },
        one.peer,
      );
    }
  }
  /* The items of a shared hierarchy changed, or a document of it arrived: the guests get the items as they are now
     and every document they do not hold yet. */
  itemsChanged(): void {
    if (!('scope' in this.side)) {
      return;
    }
    const items = this.side.scope.items();
    const open = new Set(items.filter(item => item.open).map(item => item.id));
    for (const one of this.guests()) {
      for (const id of one.sent) {
        if (!open.has(id)) {
          one.sent.delete(id);
        }
      }
      this.send({ v: 1, t: 'items', items }, one.peer);
      this.documentsTo(one, items);
    }
    for (const [key] of this.stepsOf) {
      if (key && !open.has(key)) {
        this.stepsOf.delete(key);
      }
    }
    this.changed();
  }
  /* the document was renamed or moved: the guests get the new breadcrumb */
  trailChanged(): void {
    this.send({ v: 1, t: 'trail', trail: this.side.trail() });
  }
  /* what the host does now, sent to the guests */
  hostDoing(doing: Doing): void {
    Object.assign(this.me.doing, doing);
    this.send({ v: 1, t: 'presence', by: this.me.id, ...doing });
    this.changed();
  }
  protected byPeer(peer: string): Kept | undefined {
    return [...this.participants.values()].find(one => one.peer === peer && one.state !== 'gone');
  }
  protected refuse(peer: string, code: RefusedCode, message?: string): void {
    this.send(
      { v: 1, t: 'refused', code, message: message ?? perhaps(MESSAGES[code as keyof typeof MESSAGES]) ?? '' },
      peer,
    );
  }
  protected async joining(message: Extract<GuestMessage, { t: 'join' }>, from: From): Promise<void> {
    const link = this.links.find(one => one.code === message.link);
    const valid = !!link && !link.ended && link.until > this.now() && !this.banned.has(from.user);
    if (!valid) {
      /* the same answer as a link that never was, later each time (FR-025) */
      const tries = this.wrong.get(from.user) ?? { count: 0 };
      this.wrong.set(from.user, tries);
      const ms = Math.min(FIRST_WAIT_MS * 2 ** tries.count, MOST_WAIT_MS);
      tries.count++;
      await this.wait(ms);
      this.refuse(from.peer, 'link');
      return;
    }
    if (this.guests().length >= MOST_GUESTS) {
      /* a guest that is away gives its place to one that comes, the one away longest first */
      const away = this.guests()
        .filter(one => one.state === 'away')
        .sort((one, other) => (one.awaySince ?? 0) - (other.awaySince ?? 0))[0];
      if (!away) {
        this.refuse(from.peer, 'full');
        return;
      }
      this.remove(away);
    }
    if (!('scope' in this.side) && !this.side.drawing()) {
      return;
    }
    /* a guest that comes back while it is away is the participant it was */
    let one = [...this.participants.values()].find(kept => kept.user === from.user && kept.state === 'away');
    if (one) {
      one.peer = from.peer;
      one.state = 'here';
      delete one.awaySince;
    } else {
      const taken = [...this.participants.values()].filter(kept => kept.state !== 'gone').map(kept => kept.avatar);
      one = {
        id: from.peer,
        peer: from.peer,
        user: from.user,
        name: message.name.trim(),
        avatar: this.avatars.next(taken),
        access: link.access,
        state: 'here',
        link: link.code,
        doing: {},
        heardAt: this.now(),
        sent: new Set(),
      };
      this.participants.set(one.id, one);
    }
    this.welcome(one);
    this.broadcastRoster();
    /* what the others are doing already, as what they marked before this one came, is told to it too */
    for (const other of this.participants.values()) {
      if (other !== one && other.state !== 'gone' && Object.keys(other.doing).length) {
        this.send({ v: 1, t: 'presence', by: other.id, ...other.doing }, one.peer);
      }
    }
  }
  /* Answers what a guest asks to look at, in as many parts as its text takes. It waits for no change that is carried
     out, and none waits for it. */
  protected async answer(one: Kept, { id, name, args, doc }: Extract<GuestMessage, { t: 'ask' }>): Promise<void> {
    const wrong = (why: string): void => {
      this.send({ v: 1, t: 'answer', id, part: 0, parts: 1, text: '', wrong: why.slice(0, 400) }, one.peer);
    };
    const under = this.asking.get(one.id) ?? 0;
    if (!this.side.asked || (this.scoped && !this.docSide(doc))) {
      wrong('The host does not share that.');
      return;
    }
    if (under >= MOST_ASKING) {
      wrong('Too much is asked of the host at once.');
      return;
    }
    this.asking.set(one.id, under + 1);
    try {
      const text = await this.side.asked(name, args, doc);
      const parts = Math.max(1, Math.ceil(text.length / ANSWER_PART));
      if (parts > MOST_PARTS) {
        wrong('That is too large to be sent.');
        return;
      }
      for (let part = 0; part < parts && !this.ended && one.state !== 'gone'; part++) {
        const said = text.slice(part * ANSWER_PART, (part + 1) * ANSWER_PART);
        this.send({ v: 1, t: 'answer', id, part, parts, text: said }, one.peer);
      }
    } catch (error) {
      wrong(error instanceof Error ? error.message : String(error));
    } finally {
      const left = (this.asking.get(one.id) ?? 1) - 1;
      if (left) {
        this.asking.set(one.id, left);
      } else {
        this.asking.delete(one.id);
      }
    }
  }
  /* carries out a change of a participant on the drawing: kept as its step, written, and sent to everyone */
  protected async carryOut(
    one: Kept,
    label: string,
    found: { key: string; side: DocSide },
    drawing: Shared,
    change: Change,
    asStep: boolean,
    of?: number,
  ): Promise<void> {
    if (isEmpty(change)) {
      if (of !== undefined) {
        this.welcome(one);
      }
      return;
    }
    const { form } = found.side;
    /* a change of an object the host holds otherwise by now is merged with it, where its kind merges (FR-036) */
    change = mergedChange(drawing, change, form.lines);
    if (asStep) {
      this.steps(found.key, form).did(one.id, label, drawing, change);
    }
    await found.side.write(applied(drawing, change, form.lines));
    this.patched(one, change, label, found, of);
  }
  private patched(one: Kept, change: Change, label: string, found: { key: string; side: DocSide }, of?: number): void {
    this.seq++;
    const patch = patchOf(change, label, found.side.form.lines);
    for (const guest of this.guests()) {
      this.send(
        {
          v: 1,
          t: 'patched',
          seq: this.seq,
          by: one.id,
          patch,
          ...(guest === one && of !== undefined ? { of } : {}),
          ...this.labelsOf(guest.id, found.key),
          ...this.ofDoc(found.key),
        },
        guest.peer,
      );
    }
    this.changed();
  }
  protected async undoOf(one: Kept, redo: boolean, doc?: string): Promise<string | undefined> {
    const found = this.docSide(doc);
    const now = found?.side.drawing();
    if (!found || !now) {
      return 'The drawing cannot be read.';
    }
    const steps = this.steps(found.key, found.side.form);
    const taken = redo ? steps.redo(one.id, now.drawing) : steps.undo(one.id, now.drawing);
    if ('refused' in taken) {
      this.changed();
      if (one !== this.me) {
        this.patchedLabels(one, found.key);
      }
      return taken.refused;
    }
    await this.carryOut(one, taken.label, found, now.drawing, taken.change, false);
    return undefined;
  }
  /* tells a guest its own labels where nothing changed */
  private patchedLabels(one: Kept, key: string): void {
    if (!key) {
      this.welcome(one);
      return;
    }
    const found = this.docSide(key);
    const now = found?.side.drawing();
    if (!found || !now) {
      return;
    }
    this.send(
      {
        v: 1,
        t: 'document',
        doc: key,
        document: found.side.form.welcomeText(now.identity, now.drawing),
        ...this.labelsOf(one.id, key),
      },
      one.peer,
    );
  }
}
