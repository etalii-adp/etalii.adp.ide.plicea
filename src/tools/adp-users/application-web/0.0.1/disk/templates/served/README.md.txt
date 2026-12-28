# Tasks pages

The page of the tasks, rendered on the server. A browser gets plain HTML and sends plain forms, so it works without a script. The server is [Node.js](https://nodejs.org) alone, without a framework, and asks the Tasks service.

## Run it

It needs [Node.js](https://nodejs.org) 22.18 or later, which runs TypeScript as it is. Start the service first, as its own README says, and then:

```
npm start
```

The page is at http://localhost:5173. It asks the service at http://localhost:{{api}}; the variable `API_URL` names another, and `PORT` another port for the page. While you change it, `npm run dev` starts it again by itself.

Test it with `npm test`. Its types are checked with `npm run build`, after an `npm install`.

## Where things are

| File | Holds |
| --- | --- |
| `src/server.ts` | The addresses of the site: the page, and what its forms send. |
| `src/page.ts` | The page as HTML. |
| `src/tasks.ts` | What a task is, and the calls to the service. |
| `public/styles.css` | The look, light and dark. |
