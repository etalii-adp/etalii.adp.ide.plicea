# REST API Client

A REST API Client keeps the requests of a REST API with your project, sends them, and says whether what came back is valid by the checks you give each one.

![A saved request with its parameters, and below it the answer in JSON with every check that it holds](network-client-rest.png)

## What you can do

- Save requests with their method, address, parameters, headers, cookies and body: JSON, text, XML, a form or a multipart form.
- Say who asks with a user name and password, a bearer token or an API key.
- Send a request and read its answer: the body laid out as JSON, the headers, the cookies it sets, the time it took and a log of what went over the network.
- Say when an answer is valid: hold its status, a header, a value in its JSON, its text, its time or its size to what you expect, or the whole answer to a JSON schema. Without a check, an answer is valid when its status is from 200 to 399.
- Give a service's address or a key a name under Variables, and write it as `{{name}}` in any request. A secret variable keeps its value in your own Plicea, never in the file.
- Send every request at once, and see which ones are not valid.
- Order, copy and take away requests in the list, which shows how each one last came out.
- Let the agent write requests and checks, send them, and read the last answers.
- Work on the requests together with others through Collaborate.

## Where it reaches

In Plicea on your own computer a request goes to any address your computer reaches, `localhost` included. In the online version the browser sends it, so the service has to allow web pages to call it (CORS), and the browser leaves out cookies and a few headers. The answer says so where that happens.

## How it is kept

One `.adp` file in YAML, with a line for each variable and each request, so that two people who add a request do not get in each other's way in Git.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
