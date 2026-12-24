/* What the network clients may use of this library beside its page (client/public.ts) and the form of their file
   (disk/public.ts): the document they share, what a protocol says of itself, how an answer is held to its checks, what
   is wrong with a document and how it is shared, and what their services are made of. */
export * from './document';
export * from './model/protocol';
export * from './model/bytes';
export * from './model/answer';
export * from './model/rules';
export * from './model/variables';
export * from './model/findings';
export * from './model/edits';
export { sharingOf, needsIds } from './model/sharing';
export * from './backend/public';
