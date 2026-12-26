/* What a tool's page asks its own service, and what that service tells the pages (etalii.adp spec 119, part A,
   contracts/tool-calls.md): a call for an item, answered as JSON, and the events a tool's service pushes, which a page
   is told of by the kind and topic it listens for. Nothing is kept here: each tool keeps what it was answered. */
import { fromBinary } from '@bufbuild/protobuf';
import { ToolChangesSchema, Tools } from '../gen/adp/storage/v1/tools_pb';
import { REMOTE_LIMIT_MS } from '../backend';
import type { Event } from '../gen/adp/storage/v1/envelope_pb';
import type { Link, ProjectCall } from '../link';
import { Listeners } from '../listeners';

/** What a setting of a tool comes to, in words, and whether it works. */
export interface FoundSetting {
  readonly said: string;
  readonly ok: boolean;
  /* what the tool offers to do to put it right, as the words of a button; none where it offers nothing */
  readonly fetches?: string;
  /* true where the setting names a program its tool fetched, which can be taken away again */
  readonly removes?: boolean;
}

/* The calls to the services of a project's tools, and what the tools tell the page. */
export class ToolsStore {
  private revision = 0;
  private readonly calls: ProjectCall;
  private readonly heard = new Map<string, Listeners<[unknown]>>();

  constructor(link: Link, projectId: string) {
    /* a tool's call changes nothing of the project: it waits for no other store. One may build, test or
       install for minutes: it is answered once that is done, not given up after the few seconds any other call may take */
    this.calls = link.of(projectId, true, REMOTE_LIMIT_MS);
    link.listen(
      'Tools',
      projectId,
      event => {
        this.apply(event);
      },
      () => Promise.resolve(),
      true,
    );
  }

  /** Asks the service of the tool of an item's kind, or of a tool that was added to the item by its type; what it answers, or an Error with the sentence it was refused with. */
  async call<R>(itemId: string, name: string, args: unknown, tool = ''): Promise<R> {
    const { answer } = await this.calls(Tools.method.call, {
      itemId,
      name,
      arguments: JSON.stringify(args ?? {}),
      tool,
    });
    return (answer ? JSON.parse(answer) : null) as R;
  }

  /** The same for a guest of a collaboration, who only looks at the item: the answer as the text it is, of a call its tool
      lets guests look at (ToolCall.looked). */
  async callForGuest(itemId: string, name: string, args: string, tool = ''): Promise<string> {
    return (await this.calls(Tools.method.call, { itemId, name, arguments: args, tool, forGuest: true })).answer;
  }

  /** What a setting of a tool comes to where the program runs, with the tool's settings as the dialog holds them. */
  async found(tool: string, key: string, settings: Readonly<Record<string, unknown>>): Promise<FoundSetting> {
    const { said, ok, fetches, removes } = await this.calls(Tools.method.found, {
      tool,
      key,
      settings: Object.fromEntries(Object.entries(settings).map(([name, value]) => [name, JSON.stringify(value)])),
    });
    return { said, ok, ...(fetches ? { fetches } : {}), ...(removes ? { removes } : {}) };
  }

  /** Has the tool put right what is wrong with a setting, as it offered (FoundSetting.fetches): the value the setting
      takes, as the path of the program that was installed. */
  async fetch(
    tool: string,
    key: string,
    settings: Readonly<Record<string, unknown>>,
    /* told how far it is while it runs, as the bytes of a download that came of those there are */
    progress?: (done: number, of: number) => void,
  ): Promise<string> {
    const unheard = progress
      ? this.on('found', `${tool}/${key}`, body => {
          const { done, of } = body as { done?: number; of?: number };
          progress(Number(done) || 0, Number(of) || 0);
        })
      : undefined;
    try {
      const { value } = await this.calls(Tools.method.found, {
        tool,
        key,
        settings: Object.fromEntries(Object.entries(settings).map(([name, value]) => [name, JSON.stringify(value)])),
        fetch: true,
      });
      return value;
    } finally {
      unheard?.();
    }
  }

  /** Ends a fetch of a setting that runs, as the person asked: the fetch is refused then. */
  async cancelFetch(tool: string, key: string): Promise<void> {
    await this.calls(Tools.method.found, { tool, key, settings: {}, cancel: true });
  }

  /** Takes away the program a setting names, where its tool fetched it (FoundSetting.removes). */
  async remove(tool: string, key: string, settings: Readonly<Record<string, unknown>>): Promise<void> {
    await this.calls(Tools.method.found, {
      tool,
      key,
      settings: Object.fromEntries(Object.entries(settings).map(([name, value]) => [name, JSON.stringify(value)])),
      remove: true,
    });
  }

  /** Is told what the service of a kind (its type, as adp/ai-anthropic-project) pushes under a topic, until let go. */
  on(kind: string, topic: string, run: (body: unknown) => void): () => void {
    const key = `${kind}\n${topic}`;
    let listeners = this.heard.get(key);
    if (!listeners) {
      this.heard.set(key, (listeners = new Listeners()));
    }
    return listeners.add(run);
  }

  private apply(event: Event): void {
    /* every event is told: a page that missed one asks again, as each tool's watch does */
    this.revision = Math.max(this.revision, event.revision);
    for (const one of fromBinary(ToolChangesSchema, event.changes).events) {
      let body: unknown = null;
      try {
        body = JSON.parse(one.body);
      } catch {
        continue;
      }
      this.heard.get(`${one.kind}\n${one.topic}`)?.tell(body);
    }
  }
}
