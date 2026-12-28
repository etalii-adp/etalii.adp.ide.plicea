/* The order of names in what the scripts write and check: by UTF-16 code units, as Array.prototype.sort orders text
   without a compare, and as src/core/platform/texts/order.ts says it for the sources. */
export const textOrder = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
