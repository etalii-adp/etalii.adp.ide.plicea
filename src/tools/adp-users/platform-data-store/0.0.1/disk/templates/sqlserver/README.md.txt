# SQL Server on this computer

The database of the Tasks service, in a container. It needs [Docker Desktop](https://www.docker.com/products/docker-desktop) or another Docker.

```
docker compose up -d
```

It listens at `localhost:1433`, with the user `sa` and the password `Local-only-1`. The step `database` makes the database `tasks` once the server answers. The service makes its own table the first time it starts, and puts three tasks in it. Look at them with:

```
docker compose run --rm database -Q "select * from tasks.dbo.tasks"
```

`docker compose down` stops it and keeps what is in it, and `docker compose down -v` starts it over. The password is for this computer only; a database that others reach gets one of its own, in a secrets vault.
