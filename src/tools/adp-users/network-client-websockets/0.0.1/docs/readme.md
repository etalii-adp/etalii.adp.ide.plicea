# WebSocket Client

A WebSocket Client keeps the messages you send to a service over a WebSocket, sends them, and says whether what comes back is valid by the checks you give.

![A saved request of a WebSocket with the message it sends, and below it the messages that came back with their checks](network-client-websockets.png)

## What you can do

- Save requests with their address, subprotocols, headers and the messages they send, as text or as bytes in hex or base64.
- Send a request: it connects, sends its messages, waits for as many answers as you say, and disconnects.
- Connect and stay connected, to type messages and watch what the service sends as it comes.
- Say when an answer is valid: hold its text, a value in its JSON, its bytes, how many messages came or how long they took to what you expect.
- Give a service's address or a key a name under Variables, and write it as `{{name}}` in any request. A secret variable keeps its value in your own Plicea, never in the file.
- Order, copy and take away requests in the list, which shows how each one last came out.
- Let the agent write requests and checks, send them, and read the last answers.
- Let the agent stay connected too: it sends messages, waits for what comes back, and disconnects.
- Work on the requests together with others through Collaborate.

## Where it reaches

In Plicea on your own computer it connects to any address your computer reaches. In the online version the browser connects, which reaches public services over `wss://` and sends no headers of your own.

## How it is kept

One `.adp` file in YAML, with a line for each variable and each request, so that two people who add a request do not get in each other's way in Git.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
