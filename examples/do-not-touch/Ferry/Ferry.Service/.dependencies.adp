language: csharp
read: 2026-12-27
files: 45
types:
  - { name: Ferry.Harbour.GaugeAddress, label: GaugeAddress, form: record, file: ../Ferry.Harbour/GaugeAddress.cs, line: 4, takes: [ { name: Host, type: string, by: constructor, value: true, line: 4 }, { name: Port, type: int, by: constructor, value: true, line: 4 } ] }
  - { name: Ferry.Harbour.IGaugeLine, label: IGaugeLine, form: interface, file: ../Ferry.Harbour/IGaugeLine.cs, line: 4 }
  - { name: Ferry.Harbour.SerialGaugeLine, label: SerialGaugeLine, form: class, file: ../Ferry.Harbour/SerialGaugeLine.cs, line: 8, takes: [ { name: address, type: Ferry.Harbour.GaugeAddress, by: constructor, line: 8 } ] }
  - { name: Ferry.Harbour.IDepthGauge, label: IDepthGauge, form: interface, file: ../Ferry.Harbour/IDepthGauge.cs, line: 4 }
  - { name: Ferry.Harbour.RadarGauge, label: RadarGauge, form: class, file: ../Ferry.Harbour/RadarGauge.cs, line: 4, takes: [ { name: line, type: Ferry.Harbour.IGaugeLine, by: constructor, line: 4 } ] }
  - { name: Ferry.Harbour.FloatGauge, label: FloatGauge, form: class, file: ../Ferry.Harbour/FloatGauge.cs, line: 4, takes: [ { name: line, type: Ferry.Harbour.IGaugeLine, by: constructor, line: 4 } ] }
  - { name: Ferry.Timetable.MailList, label: MailList, form: record, file: ../Ferry.Timetable/MailList.cs, line: 4, takes: [ { name: Addresses, type: System.Collections.Generic.IReadOnlyList<string>, open: System.Collections.Generic.IReadOnlyList<>, by: constructor, value: true, line: 4 } ] }
  - { name: Ferry.Timetable.INotices, label: INotices, form: interface, file: ../Ferry.Timetable/INotices.cs, line: 4 }
  - { name: Ferry.Timetable.MailNotices, label: MailNotices, form: class, file: ../Ferry.Timetable/MailNotices.cs, line: 4, takes: [ { name: list, type: Ferry.Timetable.MailList, by: constructor, line: 4 }, { name: post, type: System.IO.TextWriter, by: constructor, line: 4 } ] }
  - { name: Ferry.Timetable.FaxMachine, label: FaxMachine, form: class, file: ../Ferry.Timetable/FaxMachine.cs, line: 4, takes: [ { name: paper, type: System.IO.TextWriter, by: constructor, line: 4 } ] }
  - { name: Ferry.Timetable.FaxNotices, label: FaxNotices, form: class, file: ../Ferry.Timetable/FaxNotices.cs, line: 4, takes: [ { name: fax, type: Ferry.Timetable.FaxMachine, by: constructor, line: 4 } ] }
  - { name: Ferry.Tickets.TicketFolder, label: TicketFolder, form: record, file: ../Ferry.Tickets/TicketFolder.cs, line: 4, takes: [ { name: Path, type: string, by: constructor, value: true, line: 4 } ] }
  - { name: Ferry.Tickets.ITicketStore, label: ITicketStore, form: interface, file: ../Ferry.Tickets/ITicketStore.cs, line: 4 }
  - { name: Ferry.Tickets.FileTicketStore, label: FileTicketStore, form: class, file: ../Ferry.Tickets/FileTicketStore.cs, line: 6, takes: [ { name: folder, type: Ferry.Tickets.TicketFolder, by: constructor, line: 6 } ] }
  - { name: Ferry.Tickets.MemoryTicketStore, label: MemoryTicketStore, form: class, file: ../Ferry.Tickets/MemoryTicketStore.cs, line: 6 }
  - { name: System.IO.TextWriter, label: TextWriter, form: abstract }
  - { name: Ferry.Harbour.IHarbours, label: IHarbours, form: interface, file: ../Ferry.Harbour/IHarbours.cs, line: 4 }
  - { name: Ferry.Harbour.ChartedHarbours, label: ChartedHarbours, form: class, file: ../Ferry.Harbour/ChartedHarbours.cs, line: 4 }
  - { name: Ferry.Harbour.Fleet, label: Fleet, form: class, file: ../Ferry.Harbour/Fleet.cs, line: 4 }
  - { name: Ferry.Harbour.IWindReport, label: IWindReport, form: interface, file: ../Ferry.Harbour/IWindReport.cs, line: 4 }
  - { name: Ferry.Harbour.BuoyWind, label: BuoyWind, form: class, file: ../Ferry.Harbour/BuoyWind.cs, line: 4, takes: [ { name: line, type: Ferry.Harbour.IGaugeLine, by: constructor, line: 4 } ] }
  - { name: Ferry.Harbour.WindLimit, label: WindLimit, form: class, file: ../Ferry.Harbour/WindLimit.cs, line: 4, takes: [ { name: wind, type: Ferry.Harbour.IWindReport, by: constructor, line: 4 } ] }
  - { name: Ferry.Harbour.DepthCheck, label: DepthCheck, form: class, file: ../Ferry.Harbour/DepthCheck.cs, line: 4, takes: [ { name: gauge, type: Ferry.Harbour.IDepthGauge, by: constructor, line: 4 }, { name: harbours, type: Ferry.Harbour.IHarbours, by: constructor, line: 4 } ] }
  - { name: Ferry.Timetable.ITimetable, label: ITimetable, form: interface, file: ../Ferry.Timetable/ITimetable.cs, line: 4 }
  - { name: Ferry.Timetable.PrintedTimetable, label: PrintedTimetable, form: class, file: ../Ferry.Timetable/PrintedTimetable.cs, line: 4 }
  - { name: Ferry.Timetable.DepartureDesk, label: DepartureDesk, form: class, file: ../Ferry.Timetable/DepartureDesk.cs, line: 6, takes: [ { name: timetable, type: Ferry.Timetable.ITimetable, by: constructor, line: 6 }, { name: depth, type: Ferry.Harbour.DepthCheck, by: constructor, line: 6 }, { name: wind, type: Ferry.Harbour.WindLimit, by: constructor, line: 6 }, { name: fleet, type: Ferry.Harbour.Fleet, by: constructor, line: 6 }, { name: notices, type: Ferry.Timetable.INotices, by: constructor, line: 6 } ] }
  - { name: Ferry.Tickets.FareTable, label: FareTable, form: class, file: ../Ferry.Tickets/FareTable.cs, line: 4 }
  - { name: Ferry.Tickets.IFares, label: IFares, form: interface, file: ../Ferry.Tickets/IFares.cs, line: 4 }
  - { name: Ferry.Tickets.SummerFares, label: SummerFares, form: class, file: ../Ferry.Tickets/SummerFares.cs, line: 6, takes: [ { name: table, type: Ferry.Tickets.FareTable, by: constructor, line: 6 } ] }
  - { name: Ferry.Tickets.TicketNumbers, label: TicketNumbers, form: class, file: ../Ferry.Tickets/TicketNumbers.cs, line: 4 }
  - { name: Ferry.Tickets.TicketDesk, label: TicketDesk, form: class, file: ../Ferry.Tickets/TicketDesk.cs, line: 7, takes: [ { name: store, type: Ferry.Tickets.ITicketStore, by: constructor, line: 7 }, { name: fares, type: Ferry.Tickets.IFares, by: constructor, line: 7 }, { name: timetable, type: Ferry.Timetable.ITimetable, by: constructor, line: 7 }, { name: fleet, type: Fleet, by: constructor, line: 7 }, { name: numbers, type: Ferry.Tickets.TicketNumbers, by: constructor, line: 7 } ] }
  - { name: Ferry.Tickets.RefundDesk, label: RefundDesk, form: class, file: ../Ferry.Tickets/RefundDesk.cs, line: 6, takes: [ { name: store, type: Ferry.Tickets.ITicketStore, by: constructor, line: 6 } ] }
  - { name: Ferry.Service.MorningRound, label: MorningRound, form: class, file: MorningRound.cs, line: 7, takes: [ { name: departures, type: Ferry.Timetable.DepartureDesk, by: constructor, line: 7 }, { name: refunds, type: Ferry.Tickets.RefundDesk, by: constructor, line: 7 }, { name: settings, type: Microsoft.Extensions.Configuration.IConfiguration, by: constructor, given: true, line: 7 }, { name: log, type: Microsoft.Extensions.Logging.ILogger<Ferry.Service.MorningRound>, open: Microsoft.Extensions.Logging.ILogger<>, by: constructor, given: true, line: 7 } ] }
  - { name: Fleet, label: Fleet, form: unknown }
  - { name: Microsoft.Extensions.Configuration.IConfiguration, label: IConfiguration, form: interface }
  - { name: Microsoft.Extensions.Logging.ILogger<Ferry.Service.MorningRound>, label: ILogger<MorningRound>, form: interface }
registrations:
  - { service: Ferry.Harbour.GaugeAddress, type: Ferry.Harbour.GaugeAddress, life: singleton, how: instance, file: Composition.cs, line: 12, code: 'services.AddSingleton(new GaugeAddress(settings["Instruments:Host"] ?? "localhost", settings.GetValue("Instruments:Port", 4001)))' }
  - { service: Ferry.Harbour.IGaugeLine, type: Ferry.Harbour.SerialGaugeLine, life: singleton, how: type, file: Composition.cs, line: 13, code: "services.AddSingleton<IGaugeLine, SerialGaugeLine>()" }
  - { service: Ferry.Harbour.IDepthGauge, type: Ferry.Harbour.RadarGauge, life: singleton, how: type, when: [ { switch: 'settings["Gauge"]', values: [ radar ] } ], file: Composition.cs, line: 18, code: "services.AddSingleton<IDepthGauge, RadarGauge>()" }
  - { service: Ferry.Harbour.IDepthGauge, type: Ferry.Harbour.FloatGauge, life: singleton, how: type, when: [ { switch: 'settings["Gauge"]', values: [ Other ] } ], file: Composition.cs, line: 22, code: "services.AddSingleton<IDepthGauge, FloatGauge>()" }
  - { service: Ferry.Timetable.MailList, type: Ferry.Timetable.MailList, life: singleton, how: instance, when: [ { switch: 'settings["Notices"]', values: [ mail ] } ], file: Composition.cs, line: 28, code: 'services.AddSingleton(new MailList(settings.GetSection("MailList").Get<string[]>() ?? []))' }
  - { service: Ferry.Timetable.INotices, type: Ferry.Timetable.MailNotices, life: singleton, how: type, when: [ { switch: 'settings["Notices"]', values: [ mail ] } ], file: Composition.cs, line: 29, code: "services.AddSingleton<INotices, MailNotices>()" }
  - { service: Ferry.Timetable.FaxMachine, type: Ferry.Timetable.FaxMachine, life: singleton, how: type, when: [ { switch: 'settings["Notices"]', values: [ Other ] } ], file: Composition.cs, line: 33, code: services.AddSingleton<FaxMachine>() }
  - { service: Ferry.Timetable.INotices, type: Ferry.Timetable.FaxNotices, life: singleton, how: type, when: [ { switch: 'settings["Notices"]', values: [ Other ] } ], file: Composition.cs, line: 34, code: "services.AddSingleton<INotices, FaxNotices>()" }
  - { service: Ferry.Tickets.TicketFolder, type: Ferry.Tickets.TicketFolder, life: singleton, how: instance, when: [ { switch: 'settings["Tickets"]', values: [ file ] } ], file: Composition.cs, line: 39, code: 'services.AddSingleton(new TicketFolder(settings["TicketFolder"] ?? "."))' }
  - { service: Ferry.Tickets.ITicketStore, type: Ferry.Tickets.FileTicketStore, life: singleton, how: type, when: [ { switch: 'settings["Tickets"]', values: [ file ] } ], file: Composition.cs, line: 40, code: "services.AddSingleton<ITicketStore, FileTicketStore>()" }
  - { service: Ferry.Tickets.ITicketStore, type: Ferry.Tickets.MemoryTicketStore, life: singleton, how: type, when: [ { switch: 'settings["Tickets"]', values: [ Other ] } ], file: Composition.cs, line: 44, code: "services.AddSingleton<ITicketStore, MemoryTicketStore>()" }
  - { service: System.IO.TextWriter, type: System.IO.TextWriter, life: singleton, how: instance, file: Composition.cs, line: 47, code: services.AddSingleton<TextWriter>(Console.Out) }
  - { service: Ferry.Harbour.IHarbours, type: Ferry.Harbour.ChartedHarbours, life: singleton, how: type, file: Composition.cs, line: 48, code: "services.AddSingleton<IHarbours, ChartedHarbours>()" }
  - { service: Ferry.Harbour.Fleet, type: Ferry.Harbour.Fleet, life: singleton, how: type, file: Composition.cs, line: 49, code: services.AddSingleton<Fleet>() }
  - { service: Ferry.Harbour.IWindReport, type: Ferry.Harbour.BuoyWind, life: singleton, how: type, file: Composition.cs, line: 50, code: "services.AddSingleton<IWindReport, BuoyWind>()" }
  - { service: Ferry.Harbour.WindLimit, type: Ferry.Harbour.WindLimit, life: singleton, how: type, file: Composition.cs, line: 51, code: services.AddSingleton<WindLimit>() }
  - { service: Ferry.Harbour.DepthCheck, type: Ferry.Harbour.DepthCheck, life: singleton, how: type, file: Composition.cs, line: 52, code: services.AddSingleton<DepthCheck>() }
  - { service: Ferry.Timetable.ITimetable, type: Ferry.Timetable.PrintedTimetable, life: singleton, how: type, file: Composition.cs, line: 53, code: "services.AddSingleton<ITimetable, PrintedTimetable>()" }
  - { service: Ferry.Timetable.DepartureDesk, type: Ferry.Timetable.DepartureDesk, life: singleton, how: type, file: Composition.cs, line: 54, code: services.AddSingleton<DepartureDesk>() }
  - { service: Ferry.Tickets.FareTable, type: Ferry.Tickets.FareTable, life: singleton, how: type, file: Composition.cs, line: 55, code: services.AddSingleton<FareTable>() }
  - { service: Ferry.Tickets.IFares, type: Ferry.Tickets.SummerFares, life: singleton, how: type, file: Composition.cs, line: 56, code: "services.AddSingleton<IFares, SummerFares>()" }
  - { service: Ferry.Tickets.TicketNumbers, type: Ferry.Tickets.TicketNumbers, life: singleton, how: type, file: Composition.cs, line: 57, code: services.AddSingleton<TicketNumbers>() }
  - { service: Ferry.Tickets.TicketDesk, type: Ferry.Tickets.TicketDesk, life: singleton, how: type, file: Composition.cs, line: 58, code: services.AddSingleton<TicketDesk>() }
  - { service: Ferry.Tickets.RefundDesk, type: Ferry.Tickets.RefundDesk, life: singleton, how: type, file: Composition.cs, line: 59, code: services.AddSingleton<RefundDesk>() }
  - { service: Microsoft.Extensions.Hosting.IHostedService, type: Ferry.Service.MorningRound, life: singleton, how: type, file: Composition.cs, line: 60, code: services.AddHostedService<MorningRound>() }
roots:
  - { type: Ferry.Service.MorningRound, note: Hosted service }
switches:
  - { switch: 'settings["Gauge"]', label: Gauge, code: 'settings["Gauge"]', file: Composition.cs, line: 15, values: [ { value: radar, label: radar }, { value: Other, label: Other } ] }
  - { switch: 'settings["Notices"]', label: Notices, code: 'settings["Notices"]', file: Composition.cs, line: 26, values: [ { value: mail, label: mail }, { value: Other, label: Other } ] }
  - { switch: 'settings["Tickets"]', label: Tickets, code: 'settings["Tickets"]', file: Composition.cs, line: 37, values: [ { value: file, label: file }, { value: Other, label: Other } ] }
notes: []
places: []
