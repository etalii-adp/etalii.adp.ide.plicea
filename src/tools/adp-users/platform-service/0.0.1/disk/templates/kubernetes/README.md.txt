# On Kubernetes

What a cluster needs to run the Tasks service: a deployment and a service for each language, and one ingress. Docker Desktop has a cluster of its own, which its settings switch on.

Make the image first, from the folder of the service; the first line of its Dockerfile says how. Name it as the manifest does:

{{#csharp}}
- C#: `tasks-csharp`
{{/}}
{{#typescript}}
- TypeScript: `tasks-typescript`
{{/}}
{{#python}}
- Python: `tasks-python`
{{/}}
{{#java}}
- Java: `tasks-java`
{{/}}
{{#go}}
- Go: `tasks-go`
{{/}}
{{#rust}}
- Rust: `tasks-rust`
{{/}}

Then, from this folder:

```
kubectl apply -f tasks.yaml
kubectl get pods
```

It keeps the tasks in memory until the secret `tasks-database` says where the database is. It has the same text as `DATABASE_URL` has on this computer, with the address of a database the cluster reaches:

```
kubectl create secret generic tasks-database --from-literal=url="..."
kubectl rollout restart deployment
```

Set `replicas` higher only once there is a database: in memory, every copy keeps tasks of its own.
