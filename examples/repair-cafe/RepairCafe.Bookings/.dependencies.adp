language: csharp
read: 2026-12-29
files: 5
types:
  - { name: RepairCafe.Bookings.IClock, label: IClock, form: interface, file: Messages.cs, line: 3 }
  - { name: RepairCafe.Bookings.SystemClock, label: SystemClock, form: class, file: Messages.cs, line: 8 }
  - { name: RepairCafe.Bookings.IBookingDesk, label: IBookingDesk, form: interface, file: Bookings.cs, line: 7 }
  - { name: RepairCafe.Bookings.BookingDesk, label: BookingDesk, form: class, file: Bookings.cs, line: 12, takes: [ { name: store, type: RepairCafe.Bookings.IRepairStore, by: constructor, line: 12 }, { name: matcher, type: RepairCafe.Bookings.IMatcher, by: constructor, line: 12 }, { name: notifier, type: RepairCafe.Bookings.INotifier, by: constructor, line: 12 }, { name: rules, type: RepairCafe.Bookings.IBookingRule, by: constructor, many: true, line: 12 } ] }
  - { name: RepairCafe.Bookings.IMatcher, label: IMatcher, form: interface, file: Bookings.cs, line: 31 }
  - { name: RepairCafe.Bookings.SkillMatcher, label: SkillMatcher, form: class, file: Bookings.cs, line: 36, takes: [ { name: store, type: RepairCafe.Bookings.IRepairStore, by: constructor, line: 36 } ] }
  - { name: RepairCafe.Bookings.IBookingRule, label: IBookingRule, form: interface, file: Rules.cs, line: 4 }
  - { name: RepairCafe.Bookings.NoGasAppliances, label: NoGasAppliances, form: class, file: Rules.cs, line: 9 }
  - { name: RepairCafe.Bookings.TwoThingsPerVisit, label: TwoThingsPerVisit, form: class, file: Rules.cs, line: 15, takes: [ { name: store, type: RepairCafe.Bookings.IRepairStore, by: constructor, line: 15 } ] }
  - { name: RepairCafe.Bookings.Database, label: Database, form: class, file: Storage.cs, line: 29 }
  - { name: RepairCafe.Bookings.IRepairStore, label: IRepairStore, form: interface, file: Storage.cs, line: 6 }
  - { name: RepairCafe.Bookings.SqliteRepairStore, label: SqliteRepairStore, form: class, file: Storage.cs, line: 22, takes: [ { name: database, type: RepairCafe.Bookings.Database, by: constructor, line: 22 } ] }
  - { name: RepairCafe.Bookings.MemoryRepairStore, label: MemoryRepairStore, form: class, file: Storage.cs, line: 13 }
  - { name: RepairCafe.Bookings.INotifier, label: INotifier, form: interface, file: Messages.cs, line: 14 }
  - { name: RepairCafe.Bookings.ConsoleNotifier, label: ConsoleNotifier, form: class, file: Messages.cs, line: 20 }
  - { name: RepairCafe.Bookings.TextMessageNotifier, label: TextMessageNotifier, form: class, file: Messages.cs, line: 26, takes: [ { name: gateway, type: RepairCafe.Bookings.ISmsGateway, by: constructor, line: 26 } ] }
  - { name: RepairCafe.Bookings.ISmsGateway, label: ISmsGateway, form: interface, file: Messages.cs, line: 32 }
  - { name: RepairCafe.Bookings.SmsGateway, label: SmsGateway, form: class, file: Messages.cs, line: 37 }
  - { name: RepairCafe.Bookings.Reminders, label: Reminders, form: class, file: Messages.cs, line: 43, takes: [ { name: store, type: RepairCafe.Bookings.IRepairStore, by: constructor, line: 43 }, { name: notifier, type: RepairCafe.Bookings.INotifier, by: constructor, line: 43 }, { name: clock, type: RepairCafe.Bookings.IClock, by: constructor, line: 43 } ] }
  - { name: RepairCafe.Bookings.CsvExport, label: CsvExport, form: class, file: Storage.cs, line: 38, takes: [ { name: store, type: RepairCafe.Bookings.IRepairStore, by: constructor, line: 38 } ] }
registrations:
  - { service: RepairCafe.Bookings.IClock, type: RepairCafe.Bookings.SystemClock, life: singleton, how: type, file: Program.cs, line: 6, code: "services.AddSingleton<IClock, SystemClock>()" }
  - { service: RepairCafe.Bookings.IBookingDesk, type: RepairCafe.Bookings.BookingDesk, life: scoped, how: type, file: Program.cs, line: 7, code: "services.AddScoped<IBookingDesk, BookingDesk>()" }
  - { service: RepairCafe.Bookings.IMatcher, type: RepairCafe.Bookings.SkillMatcher, life: transient, how: type, file: Program.cs, line: 8, code: "services.AddTransient<IMatcher, SkillMatcher>()" }
  - { service: RepairCafe.Bookings.IBookingRule, type: RepairCafe.Bookings.NoGasAppliances, life: scoped, how: type, file: Program.cs, line: 11, code: "services.AddScoped<IBookingRule, NoGasAppliances>()" }
  - { service: RepairCafe.Bookings.IBookingRule, type: RepairCafe.Bookings.TwoThingsPerVisit, life: scoped, how: type, file: Program.cs, line: 12, code: "services.AddScoped<IBookingRule, TwoThingsPerVisit>()" }
  - { service: RepairCafe.Bookings.Database, type: RepairCafe.Bookings.Database, life: scoped, how: type, when: [ { switch: 'builder.Configuration["Storage"]', values: [ sqlite ] } ], file: Program.cs, line: 17, code: services.AddScoped<Database>() }
  - { service: RepairCafe.Bookings.IRepairStore, type: RepairCafe.Bookings.SqliteRepairStore, life: scoped, how: type, when: [ { switch: 'builder.Configuration["Storage"]', values: [ sqlite ] } ], file: Program.cs, line: 18, code: "services.AddScoped<IRepairStore, SqliteRepairStore>()" }
  - { service: RepairCafe.Bookings.IRepairStore, type: RepairCafe.Bookings.MemoryRepairStore, life: singleton, how: type, when: [ { switch: 'builder.Configuration["Storage"]', values: [ Other ] } ], file: Program.cs, line: 21, code: "services.AddSingleton<IRepairStore, MemoryRepairStore>()" }
  - { service: RepairCafe.Bookings.INotifier, type: RepairCafe.Bookings.ConsoleNotifier, life: singleton, how: type, when: [ { switch: builder.Environment.IsDevelopment(), values: [ Yes ] } ], file: Program.cs, line: 27, code: "services.AddSingleton<INotifier, ConsoleNotifier>()" }
  - { service: RepairCafe.Bookings.INotifier, type: RepairCafe.Bookings.TextMessageNotifier, life: singleton, how: type, when: [ { switch: builder.Environment.IsDevelopment(), values: [ No ] } ], file: Program.cs, line: 31, code: "services.AddSingleton<INotifier, TextMessageNotifier>()" }
  - { service: RepairCafe.Bookings.Reminders, type: RepairCafe.Bookings.Reminders, life: singleton, how: type, file: Program.cs, line: 34, code: services.AddSingleton<Reminders>() }
  - { service: RepairCafe.Bookings.CsvExport, type: RepairCafe.Bookings.CsvExport, life: transient, how: type, file: Program.cs, line: 35, code: services.AddTransient<CsvExport>() }
roots: []
switches:
  - { switch: 'builder.Configuration["Storage"]', label: Storage, code: 'builder.Configuration["Storage"]', file: Program.cs, line: 14, values: [ { value: sqlite, label: sqlite }, { value: Other, label: Other } ] }
  - { switch: builder.Environment.IsDevelopment(), label: Development, code: builder.Environment.IsDevelopment(), file: Program.cs, line: 25, values: [ { value: Yes, label: Yes }, { value: No, label: No } ] }
notes: []
places: []
