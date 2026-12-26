# UDP Client

A UDP Client keeps the datagrams you send to a service over UDP, sends them, and says whether what comes back is valid by the checks you give.

![A saved request over UDP with its datagram in hex, and below it the datagram that came back with its checks](network-client-udp.png)

## What you can do

- Save requests with their host, port and datagrams, as text or as bytes in hex or base64.
- Send a request and read each datagram that comes back, as text or in hex. You say how many it waits for, and for how long.
- Stay connected, to send datagrams and watch what comes back as it comes.
- Say when an answer is valid: hold its bytes, its text, how many datagrams came or the time they took to what you expect.
- Give a service's address or a key a name under Variables, and write it as `{{name}}` in any request. A secret variable keeps its value in your own Plicea, never in the file.
- Order, copy and take away requests in the list, which shows how each one last came out.
- Let the agent write requests and checks, send them, and read the last answers.
- Let the agent stay connected too: it sends messages, waits for what comes back, and disconnects.
- Work on the requests together with others through Collaborate.

## Where it reaches

Plicea on your own computer sends the datagrams, to any address your computer reaches. A browser cannot send UDP, so in the online version you can read and write the requests and not send them.

## How it is kept

One `.adp` file in YAML, with a line for each variable and each request, so that two people who add a request do not get in each other's way in Git.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
