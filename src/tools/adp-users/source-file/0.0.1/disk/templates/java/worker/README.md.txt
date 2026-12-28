# Reminders

A worker: it has no address of its own. Every ten seconds it asks the Tasks service which tasks are late, and reminds of each once a day.

## Run it

It needs Java 21 or later and [Maven](https://maven.apache.org). Start the service first, as its own README says, and then:

```
mvn spring-boot:run
```

It asks the service at http://localhost:{{api}}; the variable `TASKS_URL` names another.

{{#kafka|rabbitmq}}
It also says what happened to a task the moment the service tells it. For that both need messaging: start it as its README in the Messaging area says, and set `MESSAGING_URL` for the service and for the worker.

{{/}}
Test it with `mvn test`.

## Make it yours

`src/main/java/com/example/reminders/LateTasks.java` decides what is late and what is said of it, and `src/main/java/com/example/reminders/Messages.java` hears what happened. Do there what your solution has to do.
