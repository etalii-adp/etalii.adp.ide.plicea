id: 68rsc357p67cifzw6o2p2hjv7
name: "Structure"
kind: adp/code-rust-project-structure@0.0.1
elements:
  - { id: 2xlbkc2cebl7igzx313jli416, x: 0, y: 0, is: note, text: "# What a reading sets off\nEvery reading is **watched** as it comes in, and **priced** by the tariff of its household at the end of the month.", colour: yellow, width: 260, height: 160 }
  - { id: c7meor0kofdq3ij8dqosmn37a, x: -250, y: 260, is: figure, figure: uml/node, label: "Smart meter", width: 130, height: 80 }
  - { id: cgwkq27bmcuju4ki55t531iyx, x: -245, y: 440, is: figure, figure: flowchart/document, label: "Readings as CSV", width: 120, height: 80 }
  - { id: e01iepcbq7aav3drteva85u3f, x: 0, y: 230, is: type, type: Reading, form: struct, file: src/reading.rs, width: 200, height: 128 }
  - { id: ett4qo2wgnt746i4icv45mj6p, x: 0, y: 450, is: type, type: parse, form: function, file: src/reading.rs, width: 200, height: 77 }
  - { id: 5fd5kb8egp4w6qsjow6nr1sso, x: 0, y: 600, is: type, type: ParseError, form: struct, file: src/reading.rs, width: 200, height: 94 }
  - { id: 5xbikfkgencx4m8bw51gjwgtl, x: 300, y: 220, is: type, type: UsageWatch, form: struct, file: src/alarms/watch.rs, width: 200, height: 145 }
  - { id: 3j46p8t1e88l53zenjebb20vc, x: 600, y: 215, is: figure, figure: pattern/observer, label: Observer, width: 150, height: 110 }
  - { id: ap1og0x9uviu9bu0qazhyj6jm, x: 575, y: 40, is: type, type: AlarmSink, form: trait, file: src/alarms/alarm.rs, width: 200, height: 77 }
  - { id: 0szjk543wl9rkvmn4n4atufh9, x: 860, y: 40, is: type, type: Alarm, form: enum, file: src/alarms/alarm.rs, width: 200, height: 94 }
  - { id: egv08ft77kjsvy2wcxj3t44w0, x: 900, y: 200, is: figure, figure: uml/actor, label: "Grid operator", width: 80, height: 110 }
  - { id: 2d75yxplwxinbws1zgyly02mc, x: 575, y: 420, is: type, type: Tariff, form: trait, file: src/tariffs/mod.rs, width: 200, height: 94 }
  - { id: 83y77nk4plco4jkfurzg13i1o, x: 600, y: 570, is: figure, figure: pattern/strategy, label: Strategy, width: 150, height: 110 }
  - { id: 5dy5vxolp4bbpoatehe8t1sqo, x: 300, y: 580, is: type, type: bill_by_household, form: function, file: src/tariffs/bill.rs, width: 200, height: 94 }
  - { id: 1mpeqfd7hyno31wacutza2ecf, x: 300, y: 740, is: type, type: Bill, form: struct, file: src/tariffs/bill.rs, width: 200, height: 111 }
  - { id: ak4aiaosn55g126sja6ue0qat, x: 860, y: 460, is: type, type: DayNightTariff, form: struct, file: src/tariffs/day_night.rs, width: 200, height: 128 }
  - { id: 2fkwj6w761wpvbnnqd8uvo7sk, x: 860, y: 680, is: type, type: FlatTariff, form: struct, file: src/tariffs/flat.rs, width: 200, height: 77 }
  - { id: 6m03pr9jhziyzdmwl1lylrz5y, x: 1160, y: 0, is: note, text: "The modules of the crate, **shown as** packages.", colour: blue, width: 200, height: 90 }
  - { id: 4ttq5oxyesewnlr6j7q0uayr1, x: 1160, y: 300, is: type, type: "./lib", form: module, file: src/lib.rs, width: 160, height: 100, figure: uml/package }
  - { id: 1yeykjk1uw64b1fbxthxkxagk, x: 1440, y: 80, is: type, type: "./reading", form: module, file: src/reading.rs, width: 160, height: 100, figure: uml/package }
  - { id: f3eaaxwhz2sxnti9aadnazdtj, x: 1440, y: 230, is: type, type: "./alarms", form: module, file: src/alarms/mod.rs, width: 160, height: 100, figure: uml/package }
  - { id: e1hna4ypfz3qb4izxzpx9uda9, x: 1440, y: 380, is: type, type: "./tariffs", form: module, file: src/tariffs/mod.rs, width: 160, height: 100, figure: uml/package }
  - { id: 08qka3w9t8lir8mqbgff9j5v3, x: 1440, y: 530, is: type, type: "./usage", form: module, file: src/usage.rs, width: 160, height: 100, figure: uml/package }
relations:
  - { id: 6ovvxlsneyepsiork9u8fdnkw, from: c7meor0kofdq3ij8dqosmn37a, to: cgwkq27bmcuju4ki55t531iyx, label: sends }
  - { id: bxlpoh1h85rdo9igndt034byh, from: cgwkq27bmcuju4ki55t531iyx, to: ett4qo2wgnt746i4icv45mj6p }
  - { id: dlj38gx1szlhqslwdqa13r65r, from: ett4qo2wgnt746i4icv45mj6p, to: e01iepcbq7aav3drteva85u3f, label: makes }
  - { id: 73ghg0j4tpgwhceqa3ot3z70k, from: ett4qo2wgnt746i4icv45mj6p, to: 5fd5kb8egp4w6qsjow6nr1sso, label: "or answers" }
  - { id: 4ube6p2ejxz667rxg9lnwaoqr, from: 5xbikfkgencx4m8bw51gjwgtl, to: e01iepcbq7aav3drteva85u3f, label: follows }
  - { id: eeo4271cwlhghh6rvlsk4x0tc, from: 5xbikfkgencx4m8bw51gjwgtl, to: 3j46p8t1e88l53zenjebb20vc, fromAnchor: right, toAnchor: left, label: subject }
  - { id: 33l4b604gjbyw3ha9i9p8s50k, from: ap1og0x9uviu9bu0qazhyj6jm, to: 3j46p8t1e88l53zenjebb20vc, fromAnchor: bottom, toAnchor: top, label: observer }
  - { id: 6fg71grxwav9churwjzw2zgfa, from: ap1og0x9uviu9bu0qazhyj6jm, to: 0szjk543wl9rkvmn4n4atufh9, label: hears }
  - { id: c6vu8r8eu40df1mjmoona3ta4, from: 3j46p8t1e88l53zenjebb20vc, to: egv08ft77kjsvy2wcxj3t44w0, fromAnchor: observer-1, toAnchor: left }
  - { id: 7h6idz6eyrrig8456vysidwgy, from: 5dy5vxolp4bbpoatehe8t1sqo, to: e01iepcbq7aav3drteva85u3f, fromAnchor: left, toAnchor: bottom, label: "adds up" }
  - { id: 6js4rstlqs5givgpaceic31fn, from: 5dy5vxolp4bbpoatehe8t1sqo, to: 83y77nk4plco4jkfurzg13i1o, fromAnchor: right, toAnchor: left, label: context }
  - { id: 9l8qzt6m32oe74nd0tf5qxj92, from: 2d75yxplwxinbws1zgyly02mc, to: 83y77nk4plco4jkfurzg13i1o, fromAnchor: bottom, toAnchor: top, label: strategy }
  - { id: ehmi6rzldvuzpoicqu4q0kicr, from: 83y77nk4plco4jkfurzg13i1o, to: ak4aiaosn55g126sja6ue0qat, fromAnchor: strategy-1, toAnchor: left }
  - { id: dfh4ao8l8lg643u1s0eq4eaaq, from: 83y77nk4plco4jkfurzg13i1o, to: 2fkwj6w761wpvbnnqd8uvo7sk, fromAnchor: strategy-3, toAnchor: left }
  - { id: 5t00kk1yhiawe76vlnmtw9de8, from: ak4aiaosn55g126sja6ue0qat, to: 2fkwj6w761wpvbnnqd8uvo7sk, label: "is two of" }
  - { id: baptarall98gvzw1uu08h6ci7, from: 5dy5vxolp4bbpoatehe8t1sqo, to: 1mpeqfd7hyno31wacutza2ecf, label: answers }
  - { id: 06zqdfz3h1hfzuagnmvn318ds, from: 4ttq5oxyesewnlr6j7q0uayr1, to: 1yeykjk1uw64b1fbxthxkxagk, fromAnchor: right, toAnchor: left }
  - { id: e9871u5k11ib3u0xic893zb17, from: 4ttq5oxyesewnlr6j7q0uayr1, to: f3eaaxwhz2sxnti9aadnazdtj, fromAnchor: right, toAnchor: left }
  - { id: 8abut2095hvywkp9qt7kkndya, from: 4ttq5oxyesewnlr6j7q0uayr1, to: e1hna4ypfz3qb4izxzpx9uda9, fromAnchor: right, toAnchor: left }
  - { id: 1npwuhva4pdrayus34ipe7716, from: 4ttq5oxyesewnlr6j7q0uayr1, to: 08qka3w9t8lir8mqbgff9j5v3, fromAnchor: right, toAnchor: left }
