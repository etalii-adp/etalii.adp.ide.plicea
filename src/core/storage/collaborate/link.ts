/* The link of a collaboration (spec 102, contracts/protocol.md, research R4): the shared view's address with everything
   secret after #, which a browser sends to no server. room is the name and password of the room the pages meet in, the
   same in every link of one collaboration; link is the code of this link, which the host checks; host is the host's
   key, so that a guest takes the host's peer alone. Each is base64url; room and link are 16 random bytes. */
export const LINK_VERSION = 'v1';
const CODE_BYTES = 16;

export interface LinkParts {
  room: string;
  link: string;
  host: string;
}

const base64url = (bytes: Uint8Array): string =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/(?<!=)=+$/, '');
/* 128 bits from the source a browser has for secrets (FR-021) */
export const randomCode = (): string => base64url(crypto.getRandomValues(new Uint8Array(CODE_BYTES)));

const CODE = /^[A-Za-z0-9_-]{22}$/;
const KEY = /^[A-Za-z0-9_-]{16,200}$/;

/* the address of a link to the shared view at page */
export function linkTo(page: string, parts: LinkParts): string {
  const at = new URL(page);
  at.hash = [LINK_VERSION, parts.room, parts.link, parts.host].join('.');
  return at.href;
}

/* What the part after # of an address holds, or why it is no link: another form, or another version. */
export function linkOf(hash: string): LinkParts | { wrong: 'form' | 'version' } {
  const bare = hash.startsWith('#') ? hash.slice(1) : hash;
  const parts = bare.split('.');
  if (parts[0] !== LINK_VERSION) {
    return { wrong: /^v\d+$/.test(parts[0] ?? '') && parts.length === 4 ? 'version' : 'form' };
  }
  const [, room, link, host] = parts;
  if (parts.length !== 4 || !room || !link || !host || !CODE.test(room) || !CODE.test(link) || !KEY.test(host)) {
    return { wrong: 'form' };
  }
  return { room, link, host };
}
