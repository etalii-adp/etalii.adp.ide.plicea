/* A sign as it is drawn: its outline in the color of the text, turned as in a mirror where its line runs to the left. */
import type { VNode } from 'preact';
import type { Sign } from '../document';

export const Glyph = ({ sign, mirrored }: { sign: Sign | undefined; mirrored?: boolean }): VNode => {
  if (!sign?.shape || !sign.size) {
    return <span class="language-signs-noglyph">{sign ? sign.code : '?'}</span>;
  }
  const [wide, high] = sign.size;
  /* a low sign stays low beside a high one */
  const room = Math.max(wide, high, 130);
  return (
    <svg
      class="language-signs-glyph"
      viewBox={`${(wide - room) / 2} ${(high - room) / 2} ${room} ${room}`}
      role="img"
      aria-label={sign.name}
    >
      <path d={sign.shape} transform={mirrored ? `translate(${wide} 0) scale(-1 1)` : undefined} />
    </svg>
  );
};
