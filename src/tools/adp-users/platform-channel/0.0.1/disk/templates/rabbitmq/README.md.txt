# RabbitMQ on this computer

The messaging of the solution, in a container. It needs [Docker Desktop](https://www.docker.com/products/docker-desktop) or another Docker.

```
docker compose up -d
```

It listens at `localhost:5672`, and shows its queues at http://localhost:15672, both with the user `tasks` and the password `tasks`, which are for this computer only. The Tasks service tells what happened to a task on the exchange `tasks`, and the worker hears it from its own queue, `reminders`, once both know where RabbitMQ is. Set that in the terminal of each before you start it, in PowerShell:

```
$env:MESSAGING_URL = "amqp://tasks:tasks@localhost:5672"
```

or in a shell of macOS or Linux:

```
export MESSAGING_URL=amqp://tasks:tasks@localhost:5672
```

Another worker that has to hear everything too gets a queue of its own on the same exchange.
