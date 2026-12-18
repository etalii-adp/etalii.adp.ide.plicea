/* What settings.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */

export interface CollaborationShown {
  relays: string;
  stun: string;
  turnUrl: string;
  turnName: string;
  turnSecret: string;
  /* what each field is where it is left empty */
  defaults: { relays: string; stun: string; turn: string };
}
