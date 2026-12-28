/* What other tools may use of the Jupyter library on either side without loading a kernel (etalii.adp spec 123,
   contracts/kernel.md): the kernel interface and the messages a kernel says what came of a run in, with how they come
   to a cell's outputs. client/public.ts starts Python in the page. */
export {
  type FilesOfFolder,
  type Kernel,
  type KernelSpec,
  PAGE_PYTHON,
  type Ran,
  type Status,
  type Way,
  type Ways,
} from './kernel';
export {
  applied,
  type CellOutput,
  messageOf,
  type MimeBundle,
  NOTHING_RAN,
  type OutputMessage,
  type Running,
} from './protocol';
export { type KernelWire, made, remoteKernel, type WireMessage } from './remote';
