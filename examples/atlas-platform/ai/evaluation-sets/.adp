# Shared settings of this folder. Committed with the project.
id: 79wr6hm05sfdd389k6ux8g6v8
name: "Evaluation sets"
kind: adp/structure-group@0.0.1
accepts: [adp/ai-evaluation-set, adp/structure-group]
children:
  - { id: 2ge9ld325bny4t8enc6ap369u, file: forecast-backtest-2025.eval.jsonl, name: "Forecast backtest 2025", kind: adp/ai-evaluation-set@0.0.1 }
  - { id: 6sycbgpd34r0wbbdsowqqu0f9, file: triage-golden-set.eval.jsonl, name: "Triage golden set", kind: adp/ai-evaluation-set@0.0.1 }
