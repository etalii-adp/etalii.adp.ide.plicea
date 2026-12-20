# Shared settings of this folder. Committed with the project.
id: 3ub885byhvaq2oygn1ymss8u9
name: "AI"
kind: adp/structure-area@0.0.1
icon: sparkle
accepts: [adp/structure-group]
children:
  - { id: 6akhq95mtlk7sb266c0ziufi6, folder: models }
  - { id: co8kxeyy17un4i68wstw5258f, folder: agents }
  - { id: 85btemrqqmhlo8fs0trvp3nff, folder: prompts }
  - { id: 79wr6hm05sfdd389k6ux8g6v8, folder: evaluation-sets }
  - { id: pnsldidzqxw4f67lu6y9d5hxe, folder: behavior-models }
canvas:
  - { from: 85btemrqqmhlo8fs0trvp3nff, to: co8kxeyy17un4i68wstw5258f }
  - { from: 6akhq95mtlk7sb266c0ziufi6, to: co8kxeyy17un4i68wstw5258f }
  - { from: 79wr6hm05sfdd389k6ux8g6v8, to: 6akhq95mtlk7sb266c0ziufi6 }
  - { from: pnsldidzqxw4f67lu6y9d5hxe, to: co8kxeyy17un4i68wstw5258f }
