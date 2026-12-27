# Tasks web client

The page of the tasks, in [Angular](https://angular.dev). It shows them, adds one, finishes one and removes one, by asking the Tasks service.

## Run it

It needs [Node.js](https://nodejs.org) 22.22 or later. Start the service first, as its own README says, and then:

```
npm install
npm run dev
```

The page is at http://localhost:4200. It asks the service at http://localhost:{{api}}, as `proxy.conf.json` says.

Test it with `npm test`, and make what a web server serves with `npm run build`, in `dist`. That server has to pass `/api` on to the service.

## Where things are

| File | Holds |
| --- | --- |
| `src/app/app.ts` | The page: what it knows, and what happens when somebody presses a button. |
| `src/app/new-task.ts`, `src/app/task-list.ts` | The form of a new task, and the list. |
| `src/app/tasks.ts` | What a task is, and the calls to the service. |
| `src/styles.css` | The look, light and dark. |
