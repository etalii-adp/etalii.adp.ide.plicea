# Object storage on this computer

A place for files, in a container: [Azurite](https://learn.microsoft.com/azure/storage/common/storage-use-azurite), which answers as Azure Blob Storage does. It needs [Docker Desktop](https://www.docker.com/products/docker-desktop) or another Docker.

```
docker compose up -d
```

It listens at `localhost:10000`. The connection string of every library for Azure Storage is `UseDevelopmentStorage=true`, and [Storage Explorer](https://azure.microsoft.com/products/storage/storage-explorer) shows what is in it.

The Tasks service does not use it yet. Files that belong to a task, such as a photo or an invoice, go here, and the task keeps only their names.
