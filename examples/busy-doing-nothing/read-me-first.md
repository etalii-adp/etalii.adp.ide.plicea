# Busy doing nothing

A build took 18 minutes on Tuesday and 46 minutes on Saturday, and all that was added in between was a few more tests. Where did the time go? This project unfolds a real build: the one of Plicea itself, in December 2026. It is the project of the video "Your build is busy doing nothing".

## How it is composed

- **GitHub**: the suspect. "Build" is the workflow, drawn as a diagram: every box is a job, and nothing stands to the right of anything, so everything starts at once. "Every night" is the workflow that took over the one job that does not have to run for every change.
- **Thinking**: the evidence and the reasoning. "What GitHub wrote down" is a table of four days of builds: how long a build takes, how long it had to wait for a machine, and how much machine time went into builds that never got through. "Why it gets slower" is a causal loop diagram of three loops: the quick fix, the crowd, and the one that eats itself.

## What to try

- Open **Build** and switch between **Text** and **Diagram**: the same file, twice.
- Count the machines that one build asks for. A job with a matrix counts once for each of its parts.
- Open **Why it gets slower**, choose **Visualize**, and move the slider of New tests.
- Replace the workflow with your own, and ask the same three questions.

## What the figures are

- They are read from GitHub's record of the builds in the merge queue of [etalii.adp.ide.plicea](https://github.com/etalii-adp/etalii.adp.ide.plicea/actions/workflows/build.yml). How long a build takes is the median of the builds that succeeded, from their start to their end.
- "Never got through" is the share of the machine time that went into builds that failed or were cancelled.
- 27 December counts from 05:07 UTC, after the last of the three changes: the check that takes every tool away moved to the night, half of the longest job's tests moved to its neighbours, and the queue builds two changes at once instead of five. That last one is a setting of the repository and is in no file.

## What it is not

The three changes were made on one day, so the figures do not say which of them helped the most, and one day is one day. The arrows of the causal loop diagram are reasoning, not a measurement. The workflow is a copy to look into, with a few names left out; run from here it does nothing.
