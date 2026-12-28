# API gateway

The one way in from outside, with [nginx](https://nginx.org): every service is behind one address. It needs [Docker Desktop](https://www.docker.com/products/docker-desktop) or another Docker. Start the service first, as its own README says, and then:

```
docker compose up
```

| Address | Goes to |
| --- | --- |
| http://localhost:5080/api/tasks | The Tasks service at port {{api}} |
{{#csharp}}
| http://localhost:5080/csharp/api/tasks | The service in C# |
{{/}}
{{#typescript}}
| http://localhost:5080/typescript/api/tasks | The service in TypeScript |
{{/}}
{{#python}}
| http://localhost:5080/python/api/tasks | The service in Python |
{{/}}
{{#java}}
| http://localhost:5080/java/api/tasks | The service in Java |
{{/}}
{{#go}}
| http://localhost:5080/go/api/tasks | The service in Go |
{{/}}
{{#rust}}
| http://localhost:5080/rust/api/tasks | The service in Rust |
{{/}}

A new service gets a `location` of its own in `nginx.conf`; start the gateway again after a change. A web client goes through the gateway too when its `API_URL` is `http://localhost:5080`.

With Docker on Linux, a container reaches only what listens to the whole network, so start the service that way there.
{{#csharp}}
In C# that is `dotnet run --project Tasks.Api -- --urls http://+:{{port-csharp}}`.
{{/}}
{{#python}}
In Python that is the variable `HOST=0.0.0.0`.
{{/}}
