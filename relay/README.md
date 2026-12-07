# The relay to GitHub's git service

The showcase of Plicea holds a real clone of this repository in the visitor's browser (etalii.adp spec 105). A browser cannot ask GitHub's git service itself, which answers no other site's page, so it asks this relay: a Cloudflare Worker named `plicea-git`, at `https://plicea-git.<account subdomain>.workers.dev`, that passes on the two requests of a clone or a fetch of `etalii-adp/etalii.adp.ide.plicea` and nothing else. The contract is etalii.adp's `specs/105-plicea-showcase-from-github/contracts/relay.md`.

| File | Holds |
|---|---|
| `handler.ts` | All of it, knowing no platform: a request and its settings in, a response out. It passes on `GET …/info/refs?service=git-upload-pack` and `POST …/git-upload-pack` of this repository, answers the browser's preflight, and refuses every other path, method and origin, a body over 1 MB and a caller over the limit. It sends GitHub no credential and no cookie, and passes back only the status, the type and the body |
| `worker.ts` | The Worker: hands `handler.ts` the list of origins and the rate limiting binding, keyed by the caller's address |
| `wrangler.toml` | The Worker's name, `ALLOWED_ORIGINS` (Plicea's own pages, and `localhost` for development) and the binding `LIMIT`, 60 requests in 60 seconds |

It keeps nothing, has no secret, and never writes to GitHub: a visitor's commits stay in their browser.

## Tests

`test/unit/relay.test.ts` holds `handler.ts` to the contract. `test/unit/relayed.ts` runs it in Node in front of a stand-in of GitHub (`test/support/git-stand-in.mjs`, a bare copy of a repository served by `git http-backend`), so every test that clones over HTTP goes through the relay's own code and none reaches GitHub; `test/unit/clone-by-commit.test.ts` clones and fetches through it as the page does.

## Deployment

The `relay` job of the Build workflow deploys it with `npx wrangler deploy --config relay/wrangler.toml` on a push to `develop`, once every other check passed. It needs the GitHub secret `CLOUDFLARE_API_TOKEN` (a Cloudflare API token from the template "Edit Cloudflare Workers"); without it the job says so and passes. The account is the one the Notion add-ons' service runs in.
