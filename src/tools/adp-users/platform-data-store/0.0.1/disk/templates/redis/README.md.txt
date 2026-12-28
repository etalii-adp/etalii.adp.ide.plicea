# Redis on this computer

A cache, in a container. It needs [Docker Desktop](https://www.docker.com/products/docker-desktop) or another Docker.

```
docker compose up -d
```

It listens at `localhost:6379` and asks no password, so it is for this computer only. Try it with:

```
docker compose exec redis redis-cli set greeting hello EX 60
docker compose exec redis redis-cli get greeting
```

The Tasks service does not use it yet: it answers from its store every time. Put the cache in front of that store when an answer takes too long, and let every change of a task take its answer out of it.
