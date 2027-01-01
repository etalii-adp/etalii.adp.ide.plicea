# Platform service

A designer for a service of the platform a solution runs on: its hosting, a managed database or message bus, or an identity provider.

![The Key vault as a form](platform-service.png)

## What you can do

- Name a platform service and keep it in the Platform area of a solution.
- Let the New Project wizard add the services of the hosting it chose: platform as a service, Kubernetes, serverless functions or own servers.
- Add sections and settings of your own from the Toolbox: a text, a number, a choice, a list of words, a switch, a secret or a link to another item. Rename, move and remove them in the Properties.
- Write down where a secret is kept. The secret itself never goes in the file.
- Ask the agent to change it with you, and work on it together with others.

## How it is kept

One `.service.yaml` file, in YAML with each section on a line of its own.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
