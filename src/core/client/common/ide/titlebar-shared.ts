/* What titlebar.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */

/* what the status bar says of the storage, when it is not simply there */
export interface StorageNote {
  text: string;
  offline: boolean;
}
