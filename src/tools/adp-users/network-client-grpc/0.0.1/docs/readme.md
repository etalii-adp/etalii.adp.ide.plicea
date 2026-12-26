# gRPC Client

A gRPC Client keeps calls of the methods of gRPC services, with their messages written in JSON, makes them, and says whether what is answered is valid by the checks you give.

![A saved call of a gRPC method with its message in JSON, and below it the answer with its status and its checks](network-client-grpc.png)

## What you can do

- Choose a method from those the service has: Plicea asks the service for them through server reflection and fills in a message for you to change.
- Paste a `.proto` for a service that has no reflection.
- Call every kind of method: one message or a stream of them, answered by one message or a stream.
- Send metadata with a call, over TLS or without it.
- Say when an answer is valid: hold its status, a value in its JSON, the number of messages or the time it took to what you expect. Without a check, a call is valid when its status is `OK`.
- Give a service's address or a key a name under Variables, and write it as `{{name}}` in any request. A secret variable keeps its value in your own Plicea, never in the file.
- Order, copy and take away requests in the list, which shows how each one last came out.
- Let the agent write requests and checks, send them, and read the last answers.
- Work on the requests together with others through Collaborate.

## Where it reaches

Plicea on your own computer makes the calls, to any address your computer reaches. A browser cannot speak gRPC, so in the online version you can read and write the calls and not make them.

A pasted `.proto` may import the files that come with protobuf, such as `google/protobuf/timestamp.proto`. Messages of other files belong in the same text.

## How it is kept

One `.adp` file in YAML, with a line for each variable and each request, so that two people who add a request do not get in each other's way in Git.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
