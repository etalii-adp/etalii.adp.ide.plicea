id: 12pva1n6xradwwtu22ca24xhu
name: "How we write software"
kind: adp/knowledge-path-dependence@0.0.1
steps:
  - { id: 0j4n7fn0t7hoos94tklb0subk, name: "Code for the machine", x: 0, y: 0, when: "1949", note: "Programs were written as the instructions of one machine." }
  - { id: 121ktb8c1w7kw0mefa08ywwpb, name: "Compilers translate", x: 240, y: 0, when: "1957", note: "FORTRAN, for the IBM 704. Source: Wikipedia, Fortran." }
  - { id: 05ncbttoby2z8qh3qm5x0l3ft, name: "The answers are online", x: 480, y: 0, when: "2008", note: "Stack Overflow starts. Source: Wikipedia, Stack Overflow.", icon: globe }
  - { id: 0emhpgst7omakubfqgwl7t66s, name: "The editor finishes the line", x: 720, y: 0, when: "2021", note: "The preview of GitHub Copilot. Source: Wikipedia, GitHub Copilot." }
  - { id: 17hwixg5nvh2c7lmqpupszton, name: "A chat writes the function", x: 960, y: 0, when: "2022", note: "ChatGPT, 30 November. Source: Wikipedia, ChatGPT." }
  - { id: 08nkc2y2gyt820l17yfz97k5n, name: "Agents make the change", x: 1200, y: 0, when: "2025", note: "Agents read a repository, change many files and run the tests.", icon: robot }
  - { id: 18f8hbjarsx3c2s5fcj0bh2y4, name: "Nine in ten, every week", x: 1440, y: 0, when: "2026", note: "90% of 15,000 professional developers use coding agents at work at least weekly, 68% daily. Source: JetBrains, 2026.", icon: people }
  - { id: 1mobooej7q25lonxs4h95jttg, name: "Nobody reads the code", x: 1680, y: 0, when: 2030s, note: "Where the path leads if nothing changes. An estimate, not a prediction." }
  - { id: 1oqtsvdl36qwyfojjyikftdfn, name: "Nobody still can", x: 1920, y: 0, when: 2040s, note: "What is not practiced is not passed on. An estimate, not a prediction." }
  - { id: 0slo8t51d7cbi7vig7ep24hqy, name: "Assembly for everything", x: 240, y: -120, when: 1960s, note: "It is still written where every cycle counts, and hardly anywhere else." }
  - { id: 18j1dzo0l5yr4lndzrgyko403, name: "Drawn, not typed", x: 480, y: -220, when: 1980s, note: "CASE tools promised programs from diagrams. Source: Wikipedia, Computer-aided software engineering." }
  - { id: 0tbk48khrs9nxbvmti8vssr7m, name: "Proved, not tested", x: 480, y: 160, when: "1969", note: "Hoare logic. Used for a few programs that may never fail. Source: Wikipedia, Hoare logic." }
  - { id: 10hj76c4a5wevuykgax85ndcz, name: "A model on your own machine", x: 1200, y: -200, when: "2023", note: "Models with open weights. Source: Wikipedia, Llama (language model)." }
  - { id: 0wao44a89ljfqphwlzrmgi8l2, name: "Everything by hand", x: 1680, y: 210, when: 2030s, note: "Nobody forbids it. It is only very far from what everybody does.", icon: keyboard }
  - { id: 1dtb7og1nsei2aacld52cnb4g, name: "AI writes, people understand", x: 1680, y: -210, when: 2030s, note: "Tests that people can read, a model that can be swapped, now and then a task by hand: each makes the distance smaller.", icon: user }
ways:
  - { id: 1lbgy8re3vsp3c17h2jcjnlu8, from: 0j4n7fn0t7hoos94tklb0subk, to: 121ktb8c1w7kw0mefa08ywwpb, happened: taken, pull: 60, distance: 10 }
  - { id: 1f8urqtdhqxx28qzviz7hwx1i, from: 0j4n7fn0t7hoos94tklb0subk, to: 0slo8t51d7cbi7vig7ep24hqy, happened: opened, pull: 20, distance: 70, note: "The pull and the distance are estimates." }
  - { id: 09h9h3224dof7p0quzrwyckb4, from: 121ktb8c1w7kw0mefa08ywwpb, to: 05ncbttoby2z8qh3qm5x0l3ft, happened: taken, pull: 60, distance: 5 }
  - { id: 15zgmmxuwp6iy68nt5vudshmh, from: 121ktb8c1w7kw0mefa08ywwpb, to: 18j1dzo0l5yr4lndzrgyko403, happened: ajar, pull: 22, distance: 90, note: "The pull and the distance are estimates." }
  - { id: 0vk67u6q9wtkki3nnrx39ahxz, from: 121ktb8c1w7kw0mefa08ywwpb, to: 0tbk48khrs9nxbvmti8vssr7m, happened: ajar, pull: 20, distance: 90, note: "The pull and the distance are estimates." }
  - { id: 0q9zjsk5kk6c5ls177aspcrec, from: 05ncbttoby2z8qh3qm5x0l3ft, to: 0emhpgst7omakubfqgwl7t66s, happened: taken, pull: 62, distance: 8 }
  - { id: 0p9bo7b26hjr17bz36dfedo2d, from: 0emhpgst7omakubfqgwl7t66s, to: 17hwixg5nvh2c7lmqpupszton, happened: taken, pull: 64, distance: 10 }
  - { id: 1kttv8k1qh3ippzrb7co5jfo6, from: 17hwixg5nvh2c7lmqpupszton, to: 08nkc2y2gyt820l17yfz97k5n, happened: taken, pull: 66, distance: 12 }
  - { id: 155stdxnztchbq9biv3th3xy5, from: 17hwixg5nvh2c7lmqpupszton, to: 10hj76c4a5wevuykgax85ndcz, happened: ajar, pull: 20, distance: 60, note: "The pull and the distance are estimates." }
  - { id: 0chljwn1h8hww40490ib4vdi9, from: 08nkc2y2gyt820l17yfz97k5n, to: 18f8hbjarsx3c2s5fcj0bh2y4, happened: taken, pull: 66, distance: 5 }
  - { id: 0q8uldbcm4pmgwn7jlrngebsn, from: 18f8hbjarsx3c2s5fcj0bh2y4, to: 1mobooej7q25lonxs4h95jttg, happened: unknown, pull: 50, distance: 8, note: "The pull and the distance are estimates." }
  - { id: 15te2biy7yzkqnour80kcwpva, from: 1mobooej7q25lonxs4h95jttg, to: 1oqtsvdl36qwyfojjyikftdfn, happened: unknown, pull: 45, distance: 5, note: "The pull and the distance are estimates." }
  - { id: 1d14nsdron4qlfnx2qog10yoz, from: 18f8hbjarsx3c2s5fcj0bh2y4, to: 0wao44a89ljfqphwlzrmgi8l2, happened: unknown, pull: 28, distance: 95, note: "The pull and the distance are estimates." }
  - { id: 0nfn0btzy2qdrjbul8p6bzp85, from: 18f8hbjarsx3c2s5fcj0bh2y4, to: 1dtb7og1nsei2aacld52cnb4g, happened: unknown, pull: 62, distance: 85, note: "So far from how everybody works that it hardly opens. Make the distance smaller and see where the main path turns. The pull and the distance are estimates." }
gravity:
  - { id: 0nxv23ir0m66p3cjpaylpt4bo, name: "Nobody learns machine code", step: 121ktb8c1w7kw0mefa08ywwpb, strength: 30, x: 240, y: 100, note: "The strength is an estimate." }
  - { id: 0x5j8dhn9aaho8vct841ej2mb, name: "Every week is faster", step: 0emhpgst7omakubfqgwl7t66s, strength: 20, x: 720, y: 100, note: "The strength is an estimate." }
  - { id: 1oufmwgnnexfasd56gjxwnejf, name: "Nobody wants to go back", step: 08nkc2y2gyt820l17yfz97k5n, strength: 35, x: 1200, y: 100, note: "30% to 50% of the developers in a study did not hand in some tasks, as they did not want to do them without AI. Source: METR, February 2026. The strength is an estimate." }
  - { id: 1ivoan9j06wqp5gowz0zms9w4, name: "We learn less", step: 08nkc2y2gyt820l17yfz97k5n, strength: 25, x: 1080, y: 200, note: "In a trial with 52 engineers, those who learned a library with AI scored 50% on a test, those who did it by hand 67%. Source: Anthropic, January 2026. The strength is an estimate." }
  - { id: 1j0mv7a6rk9hylwvbqc48kabd, name: "Code that nobody read", step: 18f8hbjarsx3c2s5fcj0bh2y4, strength: 25, x: 1440, y: 100, note: "Who never read it cannot change it without help. The strength is an estimate." }
  - { id: 1f2jaydmir0gintvryf8nkxwu, name: "One protocol for every agent", step: 18f8hbjarsx3c2s5fcj0bh2y4, strength: 15, x: 1440, y: -100, note: "The Model Context Protocol and AGENTS.md moved to a foundation of their own in December 2025. It holds us to agents, and it makes one agent easier to swap for another. The strength is an estimate." }
