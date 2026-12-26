/* What check.tsx draws, worked out without markup: its state, what it computes and what its events do. The template
   beside it holds only what is drawn. */
import type { DeepReadonly } from '../../../../../core/client/common/tool/kit';
import type { CheckDocument } from './document';

/* what Check shows and what its events do, worked out before it is drawn */
export function useCheck({
  doc,
  column,
  run,
}: {
  doc: DeepReadonly<CheckDocument> | null;
  column: string;
  run: () => void;
}): {
  rows: ReadonlyArray<readonly [string, 'Passed' | 'Failed' | 'Not run', string]>;
  column: string;
  run: () => void;
} {
  const rows = doc?.rows ?? [];
  return { rows, column, run };
}
