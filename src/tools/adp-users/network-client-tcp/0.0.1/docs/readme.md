# TCP Client

A TCP Client keeps what you send to a service over a TCP connection, sends it, and says whether what comes back is valid by the checks you give.

![A saved request over TCP with the line it sends, and below it the text that came back with its checks](network-client-tcp.png)

## What you can do

- Save requests with their host, port and messages, as text or as bytes in hex or base64, with or without TLS.
- Choose what follows each text: the line end most text protocols want, another one, or nothing.
- Send a request and read the answer as text or in hex. It is complete once the service closes the connection, or once nothing more came for a while that you set.
- Connect and stay connected, to type lines and watch what the service sends as it comes.
- Say when an answer is valid: hold its text, its bytes, its size or the time it took to what you expect.
- Give a service's address or a key a name under Variables, and write it as `{{name}}` in any request. A secret variable keeps its value in your own Plicea, never in the file.
- Order, copy and take away requests in the list, which shows how each one last came out.
- Let the agent write requests and checks, send them, and read the last answers.
- Let the agent stay connected too: it sends messages, waits for what comes back, and disconnects.
- Work on the requests together with others through Collaborate.

## Where it reaches

Plicea on your own computer makes the connections, to any address your computer reaches. A browser cannot open a TCP connection, so in the online version you can read and write the requests and not send them.

## How it is kept

One `.adp` file in YAML, with a line for each variable and each request, so that two people who add a request do not get in each other's way in Git.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
