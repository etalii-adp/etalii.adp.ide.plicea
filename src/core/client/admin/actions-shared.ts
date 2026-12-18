/* What actions.tsx and the module that draws it both use, without markup: its types, its constants and its helpers. The
   template imports nothing of its module, which draws it, so what both read is here. */

export const many = (count: number, one: string, more: string): string => `${count} ${count === 1 ? one : more}`;
