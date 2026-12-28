/* The fields of a network client that are typed in, and the view the page opens. */
import { type Dispatch, type StateUpdater, useEffect, useRef, useState } from 'preact/hooks';
import { type MessageForm, type NetDocument, type NetRequest, emptyDocument } from '../document';
import { type Protocol, valueOf } from '../format/protocol';
import { CHECKS, type ClientShown } from './page';
import { type VNode, h } from 'preact';
import { type Tool, toolBy } from '../../../../../core/client/portal/tool/kit';

/** What a person types in a field, which is theirs until they leave it: a page that is drawn again meanwhile, as when an
    answer arrives, leaves it as it is. */
export function useTyped(
  value: string,
  commit: (value: string) => void,
): {
  value: string;
  onInput: (event: { currentTarget: { value: string } }) => void;
  onChange: (event: { currentTarget: { value: string } }) => void;
} {
  const [typed, setTyped] = useState<string | undefined>();
  /* what was typed is let go once the value is another; not as the field first shows, where a person can have typed
     before this runs */
  const shown = useRef(value);
  useEffect(() => {
    if (shown.current !== value) {
      shown.current = value;
      setTyped(undefined);
    }
  }, [value]);
  return {
    value: typed ?? value,
    onInput: (event: { currentTarget: { value: string } }) => {
      setTyped(event.currentTarget.value);
    },
    onChange: (event: { currentTarget: { value: string } }) => {
      if (event.currentTarget.value !== value) {
        commit(event.currentTarget.value);
      }
    },
  };
}
/** What a person writes to say over a connection, which is empty again once it was said. */
export function useMessage(say: (message: string, as: MessageForm) => void): {
  message: string;
  setMessage: Dispatch<StateUpdater<string>>;
  as: MessageForm;
  setAs: Dispatch<StateUpdater<MessageForm>>;
  send: () => void;
} {
  const [message, setMessage] = useState('');
  const [as, setAs] = useState<MessageForm>('text');
  return {
    message,
    setMessage,
    as,
    setAs,
    send: () => {
      if (message) {
        say(message, as);
        setMessage('');
      }
    },
  };
}

/** The fields of a request that are neither empty nor what holds anyway, on a tab: what its tab counts. */
export const countOn = (protocol: Protocol, request: NetRequest, tab: string): number =>
  tab === CHECKS
    ? (request.checks?.length ?? 0)
    : protocol.fields
        .filter(field => field.tab === tab && (field.form === 'pairs' || field.form === 'messages'))
        .reduce((sum, field) => sum + ((valueOf(field, request) as unknown[] | undefined)?.length ?? 0), 0);

/** A JSON text laid out; the text itself where it is none. */
export function laidOut(text: string): string {
  try {
    return JSON.stringify(JSON.parse(text), null, 2);
  } catch {
    return text;
  }
}
/* the pieces of a JSON text, each with what it is; a long text is shown in one colour, so that it shows at once */
const PIECE = /("(?:[^"\\]|\\.)*")(\s*:)?|\b(?:true|false|null)\b|-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g;
const MOST_COLOURED = 200_000;
/** The pieces a text is coloured in, where it is JSON. */
export function pieces(text: string): Array<{ readonly text: string; readonly is?: 'key' | 'str' | 'num' | 'kw' }> {
  if (text.length > MOST_COLOURED || !/^\s*[[{]/.test(text)) {
    return [{ text }];
  }
  const found: Array<{ text: string; is?: 'key' | 'str' | 'num' | 'kw' }> = [];
  let at = 0;
  for (const piece of text.matchAll(PIECE)) {
    if (piece.index > at) {
      found.push({ text: text.slice(at, piece.index) });
    }
    if (piece[1]) {
      found.push({ text: piece[1], is: piece[2] ? 'key' : 'str' });
      if (piece[2]) {
        found.push({ text: piece[2] });
      }
    } else {
      found.push({ text: piece[0], is: /^[tfn]/.test(piece[0]) ? 'kw' : 'num' });
    }
    at = piece.index + piece[0].length;
  }
  found.push({ text: text.slice(at) });
  return found;
}

/** The tool of a protocol, drawn with the page of its template (page.tsx), which hands it in. */
export const viewWith =
  (Page: (props: ClientShown) => VNode) =>
  (protocol: Protocol): Tool =>
    toolBy(host =>
      host.shell.editor<NetDocument>({
        View: given => h(Page, { ...given, protocol }) as VNode,
        sheet: () => null,
        empty: emptyDocument,
        onto: 'the requests',
      }),
    );
