# Tasks service

An API that keeps tasks: what has to be done, by when, and whether it is done.

| Module | Holds |
| --- | --- |
| `tasks-domain` | What a task is and the rules it keeps. It knows nothing of HTTP or a database. |
| `tasks-service` | The endpoints, with Spring Boot, and where the tasks are kept. |

## Run it

It needs a [JDK](https://adoptium.net) 21 or later and [Maven](https://maven.apache.org/download.cgi) 3.9 or later.

```
mvn package
java -jar tasks-service/target/tasks-service.jar
```

It answers at http://localhost:{{port-java}}/api/tasks and keeps the tasks in memory, so they are gone when it stops.

{{#postgres|sqlserver|mongodb}}
Start the database as its README in the Data area says, and run the service with the settings of `application-database.properties`:

```
java -jar tasks-service/target/tasks-service.jar --spring.profiles.active=database
```

{{/}}
Test it with `mvn test`.

## Make it yours

Rename the task to what your service is about, change its rules in `tasks-domain` and the tests that hold them, and the endpoints and the store follow.
