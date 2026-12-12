# The relay to the git services

The online version of Plicea holds a real clone of this repository in the visitor's browser (etalii.adp spec 105). A browser cannot ask GitHub's git service itself, which answers no other site's page, so it asks this relay: a Cloudflare Worker named `plicea-git`, at `https://plicea-git.<account subdomain>.workers.dev`, with two passages. The first passes on the two requests of a clone or a fetch of `etalii-adp/etalii.adp.ide.plicea` and nothing else (etalii.adp's `specs/105-plicea-showcase-from-github/contracts/relay.md`). The second passes on a visitor's fetch and push of a repository of their own on github.com, dev.azure.com, gitlab.com or bitbucket.org, at `/{host}/{path}.git/…` (Azure DevOps: `/dev.azure.com/{organization}/{project}/_git/{name}/…`), with the visitor's `Authorization` passed on and the service's `WWW-Authenticate` passed back (`specs/106-plicea-git-remote-origin/contracts/relay-push.md`). Plicea's own repository stays read-only on it.

| File | Holds |
|---|---|
| `handler.ts` | All of it, knowing no platform: a request and its settings in, a response out. It passes on `GET …/info/refs?service=git-upload-pack` and `POST …/git-upload-pack` of this repository and the four requests of the second passage, answers the browser's preflight, and refuses every other path, method and origin, a body over 1 MB and a caller over the limit. It sends GitHub no credential and no cookie, and passes back only the status, the type and the body |
| `worker.ts` | The Worker: hands `handler.ts` the list of origins and the rate limiting binding, keyed by the caller's address |
| `wrangler.toml` | The Worker's name, `ALLOWED_ORIGINS` (Plicea's own pages, and `localhost` for development), `HOSTS` (the hosting services of the second passage), `MOST_PUSH` (the largest push, 50 MB) and the binding `LIMIT`, 60 requests in 60 seconds |

It keeps nothing, logs nothing of a request or an answer, and has no secret. It never writes to Plicea's repository; a visitor's commits reach a repository of their own only when they push there with a token of theirs.

## Tests

`test/unit/relay.test.ts` holds `handler.ts` to the contract. `test/unit/relayed.ts` runs it in Node in front of a stand-in of GitHub (`test/support/git-stand-in.mjs`, a bare copy of a repository served by `git http-backend`), so every test that clones over HTTP goes through the relay's own code and none reaches GitHub; `test/unit/clone-by-commit.test.ts` clones and fetches through it as the page does. `test/unit/browser-git-push.test.ts` and `test/e2e/online-clone.mjs` push through its second passage to a stand-in of a hosting service that takes a token (`startHostingStandIn`).

## Deployment

The `relay` job of the Build workflow deploys it with `npx wrangler deploy --config src/collaboration-relay/wrangler.toml` on a push to `develop`, once every other check passed. It needs the GitHub secret `CLOUDFLARE_API_TOKEN` (a Cloudflare API token from the template "Edit Cloudflare Workers"); without it the job says so and passes. The account is the one the Notion add-ons' service runs in.
