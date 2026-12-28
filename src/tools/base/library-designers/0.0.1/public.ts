/* What both sides may use of the generic designers: the items of a diagram of steps, which a tool whose document is
   one lists for links (flow/items.ts), and the check of a file that opens in one of the designers, which each tool made
   of one gives as its own (service/checks/checks.ts). The checks run in the service, but a page reads the service side
   of a tool too, for what it says of sharing its document, so they are here and not in a face of the service's. */
export { flowItems } from './flow/items';
export { flowChecks, formChecks, rowChecks } from './service/checks';
