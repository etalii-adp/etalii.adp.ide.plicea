# Tasks web client

The page of the tasks, in [React](https://react.dev). It shows them, adds one, finishes one and removes one, by asking the Tasks service.

## Run it

It needs [Node.js](https://nodejs.org) 22 or later. Start the service first, as its own README says, and then:

```
npm install
npm run dev
```

The page is at http://localhost:5173. It asks the service at http://localhost:{{api}}; `vite.config.ts` says so, and the variable `API_URL` names another.

Test it with `npm test`, and make what a web server serves with `npm run build`, in `dist`. That server has to pass `/api` on to the service.

## Where things are

| File | Holds |
| --- | --- |
| `src/App.tsx` | The page: what it knows, and what happens when somebody presses a button. |
| `src/components/` | The form of a new task, and the list. |
| `src/tasks.ts` | What a task is, and the calls to the service. |
| `src/styles.css` | The look, light and dark. |
