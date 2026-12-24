# Network client library

What Plicea's network clients share: the page with the saved requests, the request and its answer, the checks that say whether an answer is valid, variables and secrets, and what the agent and Collaborate do with them.

![The page every network client has: the saved requests, the request that is chosen, and its answer with the checks](network-client-rest.png)

## What you can do

- Describe a protocol by its fields, each a line, a text, a choice, a number, a switch, a list of names and values, or a list of messages, and have the page, the checks of the file, the agent functions and the sharing made of it.
- Hold what comes back to checks: its status, a header, a value in its JSON, a JSON schema, its text, its bytes, how many messages came, the time and the size.
- Name variables as `{{name}}` in any text of a request, with secrets that stay in a person's own Plicea.
- Send once and disconnect, or stay connected and talk, with a log of what went over the network.

The REST API Client, the WebSocket Client, the gRPC Client, the TCP Client and the UDP Client are each their protocol and what sends it, on top of this library.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
