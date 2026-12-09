/* `node:http` in the worker of the showcase: no server is started there. Only the agent's MCP server would start one
   (src/core/service/workspace/agent/mcp.ts), for a coding agent the showcase never starts, so this is reached only by
   a mistake, which says so. */
const none = (): never => {
  throw new Error('The showcase starts no server.');
};
export const createServer = none;
export default { createServer };
