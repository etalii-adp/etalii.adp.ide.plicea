/* What docks.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */

/* the button of a tool window on a stripe */
export interface StripeButton {
  id: string;
  title: string;
  icon: string;
  on: boolean;
}

/* the buttons of the tool windows of one place, with what the place is called */
export interface StripeGroup {
  place: string;
  title: string;
  buttons: readonly StripeButton[];
}
