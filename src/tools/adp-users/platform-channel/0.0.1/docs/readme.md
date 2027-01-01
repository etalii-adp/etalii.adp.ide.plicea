# Message channel

A designer for a channel the services of a solution send messages over, such as a queue or a topic of a message bus.

![The Meter events channel as a form](message-channel.png)

## What you can do

- Name a channel and keep it in the Messaging area of a solution.
- Let the New Project wizard add the channels of the messaging it chose.
- Add sections and settings of your own from the Toolbox: a text, a number, a choice, a list of words, a switch, a secret or a link to another item. Rename, move and remove them in the Properties.
- Write down where a secret is kept. The secret itself never goes in the file.
- Ask the agent to change it with you, and work on it together with others.

## How it is kept

One `.channel.yaml` file, in YAML with each section on a line of its own.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
