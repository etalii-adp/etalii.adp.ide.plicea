# Task tool

A command-line tool that keeps a list of tasks in a file. It is written in TypeScript, which Node.js runs as it is.

```
npm install
node packages/cli/src/main.ts add "Call the plumber" --due 2030-05-01
node packages/cli/src/main.ts list
node packages/cli/src/main.ts done 1
```

It needs [Node.js](https://nodejs.org) 22.18 or later. The tasks are in `tasks.json` in the folder it runs in; `--file` names another. Test it with `npm test`.

`packages/core` holds the list and its rules, and `packages/cli` the commands. A new command is an entry in `commands.ts`.
