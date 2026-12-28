/* `node:http` in the worker of the online version: no server is started there. Only the agent's MCP server would start one
   (src/core/service/workspace/agent/mcp.ts), for a coding agent the online version never starts, so this is reached only by
   a mistake, which says so. */
const none = (): never => {
  throw new Error('The online version starts no server.');
};
export const createServer = none;
// oxlint-disable-next-line import/no-default-export -- a module of Node is imported as one thing too
export default { createServer };
