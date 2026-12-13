# The program that is started

Part of the [README](../../README.md) of Plicea.

This folder starts Plicea's service as a program on a person's own computer. It holds what makes the service a program you start, and nothing the service does: the service itself is `src/core/service/workspace/`, which the worker of the online version runs too, so it stays in `src/core/` where both import it.

| File | Holds |
|---|---|
| `run.mjs` | What `npm run service` runs: it builds the pages and the program where they are behind what they are built from, and starts the program with what it was given |
| `fresh.mjs` | Whether the program that was built is behind what it is built from |
| `adp-workspace.ts` | The entry point the build makes `dist/workspace/adp-workspace.mjs` of, with the pages and the example archive inside it |
| `main.ts` | The program's arguments, its banner and start code, and the start of the service on its folder |
| `http.ts` | The pages and the WebSocket, and what is refused before anything is read |
| `logging.ts` | The records of the log as lines of JSON on the error output |
| `service-exe.mjs` | The program as one executable with Node.js inside it, which winget installs as `plicea-service` |

Beside it, `src/container/` packages the program for hosting and for a container, and `src/desktop/` starts it in a window of its own. [The program](../../docs/program.md) says what the program does.
