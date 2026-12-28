/* A line of a difference as it is shown: its text, where what changed within it is marked word by word. */
import type { VNode } from 'preact';
import type { Piece } from '../../../../../git/diff/words';

export const ChangedWords = ({ text, pieces }: { text: string; pieces?: readonly Piece[] | undefined }): VNode => (
  <>{pieces ? pieces.map(piece => (piece.changed ? <span class="cw">{piece.text}</span> : piece.text)) : text}</>
);
