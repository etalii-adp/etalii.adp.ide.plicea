/* `node:net` in the worker of the online version: only isIP is asked for (src/core/service/workspace/deployment.ts) */
const V4 = /^(25[0-5]|2[0-4]\d|1?\d?\d)(\.(25[0-5]|2[0-4]\d|1?\d?\d)){3}$/;
export const isIP = (address: string): number =>
  V4.test(address) ? 4 : /^[0-9a-f:]+$/i.test(address) && address.includes(':') ? 6 : 0;
// oxlint-disable-next-line import/no-default-export -- a module of Node is imported as one thing too
export default { isIP };
