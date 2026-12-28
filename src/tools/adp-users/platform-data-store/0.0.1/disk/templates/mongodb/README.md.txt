# MongoDB on this computer

The database of the Tasks service, in a container. It needs [Docker Desktop](https://www.docker.com/products/docker-desktop) or another Docker.

```
docker compose up -d
```

It listens at `localhost:27017` and asks no password, so it is for this computer only. The service makes its own collection the first time it starts, and puts three tasks in it. Look at them with:

```
docker compose exec mongodb mongosh tasks --eval "db.tasks.find()"
```

`docker compose down` stops it and keeps what is in it, and `docker compose down -v` starts it over.
