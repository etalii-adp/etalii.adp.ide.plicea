# PDF document

A viewer for a PDF file of your project, in which sentences and paragraphs are marked and linked with the items of your other documents.

![A policy as a PDF file, with linked sentences marked in it and a link icon beside each](pdf-document.png)

## What you can do

- Add a PDF file from your computer, or show one the project has already, and read it page by page, zoomed as you like.
- Find words in it, and copy text from it.
- Right-click a sentence, a paragraph or the text you selected to link it with an item of another document: a variable of a causal loop, a requirement, a team.
- Press the link icon beside a passage to go to where it is linked, and the link icon of the item to come back to the very sentence.
- Mark many passages one after another with Sentence and Paragraph in the Toolbox.
- Ask the agent to read the PDF, find words in it, and mark and link what matters. A file of up to 8 MB and 100 pages it can also look at as you do, with its pictures, charts and tables, where the model you set takes files (Anthropic, OpenAI, and Gemini from version 3).
- Share it with Collaborate: your guests read the PDF file as you do, up to 8 MB, and mark passages together with you. Of a larger file they see the passages that are marked.

## How it is kept

The PDF file, and beside it one `.adp` file in YAML, which names the PDF file and holds the passages that are marked, each with what it says and the page it is on. The PDF file itself is never changed. Where a newer PDF file takes its place, each passage is found again by its words, and one that is no longer there is named in the Problems. An older `.pdf.json` file still opens.

---

This tool is part of [Plicea](https://plicea.net/), where every context unfolds. The tools of ADP and the hosts they run in are listed at [akmeon.net](https://akmeon.net/tools/?hosts=plicea).
