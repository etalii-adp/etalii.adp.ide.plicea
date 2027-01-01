/* What both sides may use of the generic designers: the items of a diagram of steps, which a tool whose document is
   one lists for links (flow/items.ts), and what each tool made of one gives its service as its own: the check of its
   file (service/checks.ts), how it is shared (service/sharing.ts) and what it offers the agent (service/*-agent.ts).
   Besides, what keeps each from reading a document (reads.ts). They run in the service, but a page reads the service side of a tool too, for what it says of sharing its document,
   so they are here and not in a face of the service's. */
export { flowItems } from './flow/items';
export { flowChecks, formChecks, rowChecks } from './service/checks';
export { flowSharing, formSharing, rowSharing } from './service/sharing';
export { checkAgent } from './service/check-agent';
export { flowAgent } from './service/flow-agent';
export { formAgent } from './service/form-agent';
export { flowReads, formReads, rowReads } from './reads';
