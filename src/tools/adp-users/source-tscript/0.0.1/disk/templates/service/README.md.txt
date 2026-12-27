# Tasks service

An API that keeps tasks: what has to be done, by when, and whether it is done. It is written in TypeScript, which Node.js runs as it is.

| Package | Holds |
| --- | --- |
| `packages/domain` | What a task is and the rules it keeps. It knows nothing of HTTP or a database. |
| `packages/service` | The endpoints, and where the tasks are kept. |

## Run it

It needs [Node.js](https://nodejs.org) 22.18 or later.

```
npm install
npm start
```

It answers at http://localhost:{{port-typescript}}/api/tasks and keeps the tasks in memory, so they are gone when it stops.

{{#postgres|sqlserver|mongodb}}
Start the database as its README in the Data area says, and run the service with the address in `packages/service/database.env`:

```
npm run start:database --workspace @tasks/service
```

{{/}}
Test it with `npm test`, and check its types with `npm run build`.

## Make it yours

Rename the task to what your service is about, change its rules in `packages/domain` and the tests that hold them, and the endpoints and the store follow.
