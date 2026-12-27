# Task tool

A command-line tool that keeps a list of tasks in a file.

```
mvn package
java -jar task-tool/target/task-tool.jar add "Call the plumber" --due 2030-05-01
java -jar task-tool/target/task-tool.jar list
java -jar task-tool/target/task-tool.jar done 1
```

It needs a [JDK](https://adoptium.net) 21 or later and [Maven](https://maven.apache.org/download.cgi) 3.9 or later. The tasks are in `tasks.json` in the folder it runs in; `--file` names another. Test it with `mvn test`.

`task-tool-core` holds the list and its rules, and `task-tool` the commands. A new command is a class with the annotation `@Command` and its place in `TaskTool`.
