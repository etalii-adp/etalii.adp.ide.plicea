id: 8cgx17v7s58v12vv0tdqyv5fv
name: "Stakeholders"
kind: adp/knowledge-designer@0.0.1
properties:
  - { id: cnrgu85pczg5a13409mnvffrt, name: "Name", type: text, title: true }
  - { id: 00oq133tcroznmh7da920tun1, name: "Role", type: selection, options: [{ id: 6ysor5upc7vk00e3ni8825ter, name: "Decides", colour: red }, { id: aq6spxvm3feyg9cx6f1oedohm, name: "Builds", colour: blue }, { id: 1chhvffrheb10al0h97mb5wdo, name: "Is asked" }] }
  - { id: 4p44cj2t6p7jl9ig2o7qx30ch, name: "Wants", type: text }
  - { id: 307bcd1l3v3gpfjilju6jmjj3, name: "Their part in", type: relation, target: project, limit: one }
views:
  - { id: 1d1zvzi9znb3bk4yupa9mep5h, name: "Everyone", columns: [{ property: cnrgu85pczg5a13409mnvffrt, calculate: count-all }, { property: 00oq133tcroznmh7da920tun1, calculate: count-unique }] }
  - { id: 071rrq90bpnlhbwg59gpule2c, name: "Who decides", columns: [{ property: cnrgu85pczg5a13409mnvffrt, calculate: count-all }, { property: 00oq133tcroznmh7da920tun1, calculate: count-unique }], filter: [{ property: 00oq133tcroznmh7da920tun1, operator: is, option: 6ysor5upc7vk00e3ni8825ter }] }
rows:
  - { id: 6wijv6s9y3kwe2lggbtwov3om, cells: [{ property: cnrgu85pczg5a13409mnvffrt, text: "The grid operator" }, { property: 00oq133tcroznmh7da920tun1, option: 6ysor5upc7vk00e3ni8825ter }, { property: 4p44cj2t6p7jl9ig2o7qx30ch, text: "No street over its capacity, without digging up every street" }, { property: 307bcd1l3v3gpfjilju6jmjj3, rows: [{ row: e1fx07128nf05ikycjfls0elp }] }] }
  - { id: ezpecb44t8cmw2of7tg7wprar, cells: [{ property: cnrgu85pczg5a13409mnvffrt, text: "The regulator" }, { property: 00oq133tcroznmh7da920tun1, option: 6ysor5upc7vk00e3ni8825ter }, { property: 4p44cj2t6p7jl9ig2o7qx30ch, text: "Tariffs every household can follow" }, { property: 307bcd1l3v3gpfjilju6jmjj3, rows: [{ row: dgzx32t3uemb8gyxi0q513wcg }] }] }
  - { id: 6xwovnosbasdmgfiydsj3v9ay, cells: [{ property: cnrgu85pczg5a13409mnvffrt, text: "Energy suppliers" }, { property: 00oq133tcroznmh7da920tun1, option: aq6spxvm3feyg9cx6f1oedohm }, { property: 4p44cj2t6p7jl9ig2o7qx30ch, text: "A tariff that sells" }, { property: 307bcd1l3v3gpfjilju6jmjj3, rows: [{ row: e1fx07128nf05ikycjfls0elp }] }] }
  - { id: b4h7rm87d8p87f9tijalbsyn7, cells: [{ property: cnrgu85pczg5a13409mnvffrt, text: "Charge point operators" }, { property: 00oq133tcroznmh7da920tun1, option: aq6spxvm3feyg9cx6f1oedohm }, { property: 4p44cj2t6p7jl9ig2o7qx30ch, text: "One signal to follow for every street" }, { property: 307bcd1l3v3gpfjilju6jmjj3, rows: [{ row: dgzx32t3uemb8gyxi0q513wcg }] }] }
  - { id: apygh6c1s0bqf6yj7ecbg01bn, cells: [{ property: cnrgu85pczg5a13409mnvffrt, text: "Drivers" }, { property: 00oq133tcroznmh7da920tun1, option: 1chhvffrheb10al0h97mb5wdo }, { property: 4p44cj2t6p7jl9ig2o7qx30ch, text: "A full battery in the morning" }, { property: 307bcd1l3v3gpfjilju6jmjj3, rows: [{ row: 32j9m7wcwxkj930yi065jviin }] }] }
