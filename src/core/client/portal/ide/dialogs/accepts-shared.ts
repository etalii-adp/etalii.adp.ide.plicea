/* What accepts.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */

export interface AcceptsActions {
  filter: (text: string) => void;
  toggle: (kind: string) => void;
}
