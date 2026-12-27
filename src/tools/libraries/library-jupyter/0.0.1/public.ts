/* What other tools may use of the Jupyter library on either side without loading a kernel (etalii.adp spec 123,
   contracts/kernel.md): the kernel interface and the messages a kernel says what came of a run in, with how they come
   to a cell's outputs. client/public.ts starts Python in the page. */
export * from './kernel';
export * from './protocol';
export * from './remote';
