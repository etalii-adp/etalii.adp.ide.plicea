# Shared settings of this folder. Committed with the project.
id: 85btemrqqmhlo8fs0trvp3nff
name: "Prompts"
kind: adp/structure-group@0.0.1
accepts: [adp/ai-prompt, adp/ai-prompt-queue, adp/structure-group]
children:
  - { id: dxbnztyb8tpceu6d7x7bojwnp, file: summarize-outage.prompt.md, name: "Summarize outage", kind: adp/ai-prompt@0.0.1 }
  - { id: 8rrorbywhaoe1r3lva0kbq6o1, file: explain-bill.prompt.md, name: "Explain bill", kind: adp/ai-prompt@0.0.1 }
  - { id: 24y4nwxjlxynuckdt1wvlpuoi, file: next-for-the-agent.prompts.md, name: "Next for the agent", kind: adp/ai-prompt-queue@0.0.1 }
