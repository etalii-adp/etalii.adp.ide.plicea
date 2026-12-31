id: 92ou9z5mv1auiz0lwwfoa5nkr
name: "How a sailing is decided"
kind: adp/code-dotnet-project-structure@0.0.1
elements:
  - { id: 9mja5rlr14yz9pgok846em1f2, x: 0, y: 240, is: type, type: Ferry.Timetable.DepartureDesk, form: class, file: DepartureDesk.cs, width: 200, height: 77 }
  - { id: 1pbzexy2fp6txnasa27frdkjq, x: 460, y: -60, is: type, type: Ferry.Timetable.ITimetable, form: interface, file: ITimetable.cs, width: 200, height: 77 }
  - { id: 1x473fsumoywk345bgf92u3pe, x: 900, y: -60, is: type, type: Ferry.Timetable.PrintedTimetable, form: class, file: PrintedTimetable.cs, width: 200, height: 77 }
  - { id: 5wd02thmzk4yeifdq3i7h0xvb, x: 460, y: 420, is: type, type: Ferry.Timetable.INotices, form: interface, file: INotices.cs, width: 200, height: 77 }
  - { id: 5qmcwqnzzv2gzqccohba7fa6j, x: 900, y: 300, is: type, type: Ferry.Timetable.MailNotices, form: class, file: MailNotices.cs, width: 200, height: 77 }
  - { id: 80g3ceeqzz6odxq8eit8iqyg5, x: 900, y: 480, is: type, type: Ferry.Timetable.FaxNotices, form: class, file: FaxNotices.cs, width: 200, height: 77 }
  - { id: 7mwypukgu2yd4m7m91095xwul, x: 1320, y: 480, is: type, type: Ferry.Timetable.FaxMachine, form: class, file: FaxMachine.cs, width: 200, height: 77 }
  - { id: 9ksn6p3q026k0b92nbzoarrht, x: 0, y: 520, is: type, type: Ferry.Timetable.Decision, form: record, file: Decision.cs, width: 200, height: 111 }
  - { id: 3yutfmmfu12fb4mls6pilymvf, x: 460, y: 150, is: type, type: Ferry.Timetable.Sailing, form: record, file: Sailing.cs, width: 200, height: 128 }
  - { id: aj3hhklevl0zrh12shr1f7ifc, x: -440, y: 240, is: figure, figure: uml/component, label: MorningRound, width: 130, height: 70 }
  - { id: drscy4da5kkc86aq6br662d4f, x: 460, y: 620, is: figure, figure: uml/component, label: DepthCheck, width: 130, height: 70 }
  - { id: cihbb5tlmke20dl9xpslxo6os, x: 460, y: 760, is: figure, figure: uml/component, label: WindLimit, width: 130, height: 70 }
relations:
  - { id: dw2psqxh9hfwinj6bekpnm6iv, from: aj3hhklevl0zrh12shr1f7ifc, to: 9mja5rlr14yz9pgok846em1f2, label: "every 15 minutes" }
  - { id: cqpezq94jpmbilrw5mxc3z7jt, from: 9mja5rlr14yz9pgok846em1f2, to: 1pbzexy2fp6txnasa27frdkjq, label: "what sails" }
  - { id: cqi2p85jolod87eb6r7ktj64f, from: 9mja5rlr14yz9pgok846em1f2, to: 5wd02thmzk4yeifdq3i7h0xvb, label: tells }
  - { id: b4za8ezyfqy0ebhtna397yr8g, from: 9mja5rlr14yz9pgok846em1f2, to: drscy4da5kkc86aq6br662d4f, label: "enough water?" }
  - { id: cni008diyddwza411y5n02p9a, from: 9mja5rlr14yz9pgok846em1f2, to: cihbb5tlmke20dl9xpslxo6os, label: "too much wind?" }
  - { id: 6pksm22lihiblwe4hnd0qzv5l, from: 9mja5rlr14yz9pgok846em1f2, to: 9ksn6p3q026k0b92nbzoarrht, label: makes }
  - { id: 43zzburvwb2z4ca2cku76d7ka, from: 1x473fsumoywk345bgf92u3pe, to: 1pbzexy2fp6txnasa27frdkjq }
  - { id: 2dqnn8hsrajvwlrfr2ysg6os5, from: 5qmcwqnzzv2gzqccohba7fa6j, to: 5wd02thmzk4yeifdq3i7h0xvb }
  - { id: 6lnqbpzavcodh8smm1hi819dw, from: 80g3ceeqzz6odxq8eit8iqyg5, to: 5wd02thmzk4yeifdq3i7h0xvb }
  - { id: 7czs9s7f13v879qhsbzrm6bny, from: 80g3ceeqzz6odxq8eit8iqyg5, to: 7mwypukgu2yd4m7m91095xwul, label: uses }
