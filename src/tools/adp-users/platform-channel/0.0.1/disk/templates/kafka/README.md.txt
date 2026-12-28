# Kafka on this computer

The messaging of the solution, in a container. It needs [Docker Desktop](https://www.docker.com/products/docker-desktop) or another Docker.

```
docker compose up -d
```

It listens at `localhost:9092`. The Tasks service tells what happened to a task on the topic `tasks`, and the worker hears it, once both know where Kafka is. Set that in the terminal of each before you start it, in PowerShell:

```
$env:MESSAGING_URL = "kafka://localhost:9092"
```

or in a shell of macOS or Linux:

```
export MESSAGING_URL=kafka://localhost:9092
```

Add a task, and see what was told:

```
docker compose exec kafka /opt/kafka/bin/kafka-console-consumer.sh --bootstrap-server localhost:9092 --topic tasks --from-beginning
```
