id: cm443j52z1wwdrsb1lwycs8ah
name: "Upgrade planning"
kind: adp/code-dotnet-project-structure@0.0.1
elements:
  - { id: c807evlovtywubihg8ky7ncn2, x: -40, y: 0, is: note, text: "# When does a feeder need an upgrade?\nThe planner looks for the first year in which the **peak** is more than the weakest segment carries.", colour: yellow, width: 250, height: 170 }
  - { id: ayvvycyvb9wuuvy09ytgfkcwv, x: 0, y: 290, is: type, type: Atlas.Grid.Planning.UpgradePlanner, form: class, file: UpgradePlanner.cs, width: 200, height: 77 }
  - { id: 14v02ti3bj4ng2qkieyyh5737, x: 0, y: 500, is: type, type: Atlas.Grid.Planning.UpgradePlan, form: record, file: UpgradePlan.cs, width: 200, height: 128 }
  - { id: ay7wgpzqt8pirnp29hu5507qb, x: 295, y: 0, is: type, type: Atlas.Grid.Planning.ILoadForecast, form: interface, file: ILoadForecast.cs, width: 200, height: 77 }
  - { id: 4jch3vje0t724lc1j0ysiy2dp, x: 320, y: 150, is: figure, figure: pattern/strategy, label: Strategy, width: 150, height: 110 }
  - { id: 285v8mbpa8264yifhrt4vix1z, x: 590, y: 150, is: type, type: Atlas.Grid.Planning.GrowthForecast, form: class, file: GrowthForecast.cs, width: 200, height: 77 }
  - { id: bdwoyxxvqvagkb4qefysm268a, x: 870, y: 110, is: type, type: Atlas.Grid.Planning.Season, form: enum, file: Season.cs, width: 200, height: 128 }
  - { id: 1gljf80mbdsukqs75hk66v8u3, x: 295, y: 350, is: type, type: Atlas.Grid.Planning.IFeederRepository, form: interface, file: IFeederRepository.cs, width: 200, height: 94 }
  - { id: cn6l4wp8o5hud494u9b94fsx0, x: 320, y: 520, is: figure, figure: pattern/repository, label: Repository, width: 150, height: 110 }
  - { id: 406ny4op1v73k7whr05mfhey5, x: 640, y: 525, is: type, type: Atlas.Grid.Planning.InMemoryFeederRepository, form: class, file: InMemoryFeederRepository.cs, width: 90, height: 100, figure: flowchart/database }
  - { id: 3yy52f5l8vic9h9yhbctrkx8o, x: 820, y: 480, is: note, text: "The repository keeps the feeders in memory, so it is **shown as** a database here.", colour: green, width: 200, height: 130 }
  - { id: cbjtdndln0z1sa7lqcznliecq, x: 1200, y: 0, is: figure, figure: flowchart/terminator, label: "Plan a feeder", width: 120, height: 50 }
  - { id: 5ct38az66kdlce9wcy88oxud6, x: 1200, y: 110, is: figure, figure: flowchart/process, label: "Take the peak of the next year", width: 120, height: 70 }
  - { id: f2eronqp57wo0s9idqvjj9ui8, x: 1200, y: 240, is: figure, figure: flowchart/decision, label: "Too much?", width: 120, height: 90 }
  - { id: d2smg9kkt8y6ojqpcjffeku6z, x: 1200, y: 400, is: figure, figure: flowchart/decision, label: "Last year?", width: 120, height: 90 }
  - { id: dca550didi3qzr6u10bjpn0ei, x: 1200, y: 560, is: figure, figure: flowchart/terminator, label: "No upgrade", width: 120, height: 50 }
  - { id: ey4d56uauuo35w7wziyupum1l, x: 1420, y: 245, is: figure, figure: flowchart/document, label: "Upgrade plan", width: 120, height: 80 }
relations:
  - { id: a9drhbgvct9vdnpcilpanax8e, from: ayvvycyvb9wuuvy09ytgfkcwv, to: 14v02ti3bj4ng2qkieyyh5737, label: makes }
  - { id: eiy2t50j85t4gjcba1o3k6bqi, from: ayvvycyvb9wuuvy09ytgfkcwv, to: 4jch3vje0t724lc1j0ysiy2dp, fromAnchor: top, toAnchor: left, label: context }
  - { id: 5e31a8iq99espx51lzugq74br, from: ay7wgpzqt8pirnp29hu5507qb, to: 4jch3vje0t724lc1j0ysiy2dp, fromAnchor: bottom, toAnchor: top, label: strategy }
  - { id: 3utle9kdgdpj98skp3g6swe2x, from: 4jch3vje0t724lc1j0ysiy2dp, to: 285v8mbpa8264yifhrt4vix1z, fromAnchor: strategy-2, toAnchor: left }
  - { id: 3dbecuulhx9m10mqs0izfl9tg, from: 285v8mbpa8264yifhrt4vix1z, to: bdwoyxxvqvagkb4qefysm268a, label: "differs by" }
  - { id: 905a5xso9drlyzniqhtyb0jy1, from: ayvvycyvb9wuuvy09ytgfkcwv, to: cn6l4wp8o5hud494u9b94fsx0, fromAnchor: right, toAnchor: left, label: client }
  - { id: 7c7qibqxog6vxxs7fnw4g9md4, from: 1gljf80mbdsukqs75hk66v8u3, to: cn6l4wp8o5hud494u9b94fsx0, fromAnchor: bottom, toAnchor: top }
  - { id: a03n5fx6g43ct7hg8lhdp473y, from: 406ny4op1v73k7whr05mfhey5, to: cn6l4wp8o5hud494u9b94fsx0, fromAnchor: left, toAnchor: right, label: "data source" }
  - { id: e84resvh4fipkc32ai0y07jw8, from: 3yy52f5l8vic9h9yhbctrkx8o, to: 406ny4op1v73k7whr05mfhey5 }
  - { id: 5edmg2iokmev0676dbjwm6p6x, from: cbjtdndln0z1sa7lqcznliecq, to: 5ct38az66kdlce9wcy88oxud6, fromAnchor: bottom, toAnchor: top }
  - { id: dk60vqn4jeq4efx09u5b85kxd, from: 5ct38az66kdlce9wcy88oxud6, to: f2eronqp57wo0s9idqvjj9ui8, fromAnchor: bottom, toAnchor: top }
  - { id: 03953o9pf6j6w0tvrxj1rnlom, from: f2eronqp57wo0s9idqvjj9ui8, to: ey4d56uauuo35w7wziyupum1l, fromAnchor: right, toAnchor: left, label: "yes" }
  - { id: 4qwgclrgoqlaxcmoiupmv7qco, from: f2eronqp57wo0s9idqvjj9ui8, to: d2smg9kkt8y6ojqpcjffeku6z, fromAnchor: bottom, toAnchor: top, label: "no" }
  - { id: 6763sa7jlgswqhtozsoc5rytv, from: d2smg9kkt8y6ojqpcjffeku6z, to: dca550didi3qzr6u10bjpn0ei, fromAnchor: bottom, toAnchor: top, label: "yes" }
  - { id: 256tbf0l0iz37qnlsedy8pkl2, from: d2smg9kkt8y6ojqpcjffeku6z, to: 5ct38az66kdlce9wcy88oxud6, fromAnchor: left, toAnchor: left, label: "no" }
