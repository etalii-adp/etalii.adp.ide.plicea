id: 0sxy8a4ubx6yohyo5zx7j68in
name: "Structure"
kind: adp/code-dotnet-project-structure@0.0.1
elements:
  - { id: 33a513avpvebf2cjpgzspisg1, x: 0, y: 0, is: note, text: "# From reading to alert\nA meter tells the **monitor** of every reading. The monitor holds it to each rule, and raises an alert for every one that is broken.", colour: yellow, width: 260, height: 150 }
  - { id: 7f64k49g6zwez97bb56a7que3, x: 0, y: 210, is: type, type: Atlas.Grid.Metering.IMeter, form: interface, file: Metering/IMeter.cs, width: 200, height: 111 }
  - { id: 42739svqrwvbynwg5iazrthyp, x: 0, y: 420, is: type, type: Atlas.Grid.Metering.SmartMeter, form: class, file: Metering/SmartMeter.cs, width: 200, height: 128 }
  - { id: 0k0uweh6cwy8v36e7yqujckaf, x: 285, y: 235, is: figure, figure: pattern/observer, label: Observer, width: 150, height: 110 }
  - { id: 7tkm0b6w4b1f5fa6e6cl0zh7x, x: 530, y: 230, is: type, type: Atlas.Grid.Monitoring.FeederMonitor, form: class, file: Monitoring/FeederMonitor.cs, width: 200, height: 77 }
  - { id: 3x65ey0cbnpmjdleeajhd25qt, x: 530, y: 30, is: type, type: Atlas.Grid.Monitoring.IAlertSink, form: interface, file: Monitoring/IAlertSink.cs, width: 200, height: 77 }
  - { id: 275otnjahrdjhk67wulffteiu, x: 820, y: 30, is: type, type: Atlas.Grid.Monitoring.Alert, form: record, file: Monitoring/Alert.cs, width: 200, height: 111 }
  - { id: dalfn7tus2ftkhmlhjifzfjpt, x: 820, y: 230, is: type, type: Atlas.Grid.Monitoring.AlertRule, form: class, file: Monitoring/AlertRule.cs, width: 200, height: 111 }
  - { id: 3vcm4x3fx3thkiv06sgpxj3bi, x: 1130, y: 235, is: figure, figure: pattern/template-method, label: "Template Method", width: 150, height: 110 }
  - { id: 6ukbbaubmqwksjylf3foxk8t6, x: 1080, y: 420, is: type, type: Atlas.Grid.Monitoring.OverloadRule, form: class, file: Monitoring/OverloadRule.cs, width: 200, height: 94 }
  - { id: cjzn9jbybqoqzyc170lhazd3x, x: 1340, y: 420, is: type, type: Atlas.Grid.Monitoring.VoltageDropRule, form: class, file: Monitoring/VoltageDropRule.cs, width: 200, height: 111 }
  - { id: aza4bzkmpuk7x95o3ptacnl1n, x: 530, y: 440, is: type, type: Atlas.Grid.Network.Feeder, form: class, file: Network/Feeder.cs, width: 200, height: 196 }
  - { id: 7876n3qlxheakbbs0qf6ypera, x: 820, y: 490, is: type, type: Atlas.Grid.Network.Segment, form: record, file: Network/Segment.cs, width: 200, height: 162 }
  - { id: 2nr3gmwaqaslxvvdlthxpkww8, x: 555, y: 770, is: figure, figure: pattern/strategy, label: Strategy, width: 150, height: 110 }
  - { id: 5wqsxw7tdo4tv1dcwcwv968ub, x: 820, y: 770, is: type, type: Atlas.Grid.Losses.ILossModel, form: interface, file: Losses/ILossModel.cs, width: 200, height: 77 }
  - { id: 5uapjj3323dzv1iy8py6xqnw4, x: 260, y: 780, is: type, type: Atlas.Grid.Losses.LossReport, form: record, file: Losses/LossReport.cs, width: 200, height: 145 }
  - { id: 672l550ybakmlwr5anz8yn0mt, x: 1110, y: 710, is: type, type: Atlas.Grid.Losses.ResistiveLossModel, form: class, file: Losses/ResistiveLossModel.cs, width: 200, height: 77 }
  - { id: 2wj1ilk23c0uknennjs2epesz, x: 1110, y: 860, is: type, type: Atlas.Grid.Losses.TemperatureLossModel, form: class, file: Losses/TemperatureLossModel.cs, width: 200, height: 77 }
  - { id: e9xewib24yh5galbvibq614rj, x: 1390, y: 850, is: figure, figure: pattern/decorator, label: Decorator, width: 150, height: 110 }
relations:
  - { id: c5hoi0sahkd3i7y6k5mpmvmm6, from: 42739svqrwvbynwg5iazrthyp, to: 7f64k49g6zwez97bb56a7que3, label: implements }
  - { id: bftohmhanpmkbs5aogpuiexp0, from: 7f64k49g6zwez97bb56a7que3, to: 0k0uweh6cwy8v36e7yqujckaf, fromAnchor: right, toAnchor: left, label: subject }
  - { id: 2jrzep2sb1etpe3d7vexb1zq9, from: 0k0uweh6cwy8v36e7yqujckaf, to: 7tkm0b6w4b1f5fa6e6cl0zh7x, fromAnchor: observer-2, toAnchor: left, label: observer }
  - { id: 1147qjtcctpn31hookxi7aj2l, from: 7tkm0b6w4b1f5fa6e6cl0zh7x, to: 3x65ey0cbnpmjdleeajhd25qt, label: "raises to" }
  - { id: 6ccdlcwbqvmsopxnnkhmnqnt3, from: 3x65ey0cbnpmjdleeajhd25qt, to: 275otnjahrdjhk67wulffteiu, label: takes }
  - { id: 8qs7l5z38w5mr31o6niramwif, from: 7tkm0b6w4b1f5fa6e6cl0zh7x, to: dalfn7tus2ftkhmlhjifzfjpt, label: checks }
  - { id: 9uiofcw3327i1gs8tuxmuv31n, from: 7tkm0b6w4b1f5fa6e6cl0zh7x, to: aza4bzkmpuk7x95o3ptacnl1n, label: watches }
  - { id: 1orx2n6nx64pa97u6f4u1nvib, from: dalfn7tus2ftkhmlhjifzfjpt, to: 3vcm4x3fx3thkiv06sgpxj3bi, fromAnchor: right, toAnchor: left }
  - { id: b7bl486h15fxb11owflgj3971, from: 6ukbbaubmqwksjylf3foxk8t6, to: 3vcm4x3fx3thkiv06sgpxj3bi, fromAnchor: top, toAnchor: bottom }
  - { id: 7iuvpoqxayepa3flxo25ko74q, from: cjzn9jbybqoqzyc170lhazd3x, to: 3vcm4x3fx3thkiv06sgpxj3bi, fromAnchor: top, toAnchor: right }
  - { id: 0jbt76t3mj1fhzbrkac7e1btz, from: aza4bzkmpuk7x95o3ptacnl1n, to: 7876n3qlxheakbbs0qf6ypera, label: has }
  - { id: 64f53o2m3bp702c69ayft68cs, from: 5uapjj3323dzv1iy8py6xqnw4, to: 2nr3gmwaqaslxvvdlthxpkww8, fromAnchor: right, toAnchor: left, label: context }
  - { id: 9jjzqg525fg57twerw9ej7e44, from: 5wqsxw7tdo4tv1dcwcwv968ub, to: 2nr3gmwaqaslxvvdlthxpkww8, fromAnchor: left, toAnchor: right, label: strategy }
  - { id: bsczecuolhmgupwrvfxpzq3jz, from: 672l550ybakmlwr5anz8yn0mt, to: 5wqsxw7tdo4tv1dcwcwv968ub, label: implements }
  - { id: 4v9tzor4heharb3gu1ch5qrww, from: 2wj1ilk23c0uknennjs2epesz, to: 5wqsxw7tdo4tv1dcwcwv968ub, label: wraps }
  - { id: 2bmo0vzytgqgd2o747c7t4pn6, from: 2wj1ilk23c0uknennjs2epesz, to: e9xewib24yh5galbvibq614rj, fromAnchor: right, toAnchor: left }
