language: csharp
read: 2026-12-27
files: 25
types:
  - { name: System.TimeProvider, label: TimeProvider, form: abstract }
  - { name: Microsoft.Data.Sqlite.SqliteConnection, label: SqliteConnection, form: class }
  - { name: Wheels.Backend.IBikeStore, label: IBikeStore, form: interface, file: IBikeStore.cs, line: 6 }
  - { name: Wheels.Backend.SqliteBikeStore, label: SqliteBikeStore, form: class, file: SqliteBikeStore.cs, line: 8, takes: [ { name: connection, type: Microsoft.Data.Sqlite.SqliteConnection, by: constructor, line: 8 } ] }
  - { name: Wheels.Backend.MemoryBikeStore, label: MemoryBikeStore, form: class, file: MemoryBikeStore.cs, line: 6 }
  - { name: Wheels.Backend.IPricing, label: IPricing, form: interface, file: IPricing.cs, line: 6 }
  - { name: Wheels.Backend.FreeForNeighbours, label: FreeForNeighbours, form: class, file: FreeForNeighbours.cs, line: 6 }
  - { name: Wheels.Backend.PricePerHour, label: PricePerHour, form: class, file: PricePerHour.cs, line: 6 }
  - { name: Wheels.Backend.INotifier, label: INotifier, form: interface, file: INotifier.cs, line: 4 }
  - { name: Wheels.Backend.MailNotifier, label: MailNotifier, form: class, file: MailNotifier.cs, line: 4, takes: [ { name: http, type: System.Net.Http.HttpClient, by: constructor, given: true, line: 4 }, { name: settings, type: Microsoft.Extensions.Configuration.IConfiguration, by: constructor, given: true, line: 4 } ] }
  - { name: Wheels.Backend.LogNotifier, label: LogNotifier, form: class, file: LogNotifier.cs, line: 4, takes: [ { name: log, type: Microsoft.Extensions.Logging.ILogger<Wheels.Backend.LogNotifier>, open: Microsoft.Extensions.Logging.ILogger<>, by: constructor, given: true, line: 4 } ] }
  - { name: Wheels.Backend.IBikeLock, label: IBikeLock, form: interface, file: IBikeLock.cs, line: 4 }
  - { name: Wheels.Backend.SimulatedLock, label: SimulatedLock, form: class, file: SimulatedLock.cs, line: 4, takes: [ { name: log, type: Microsoft.Extensions.Logging.ILogger<Wheels.Backend.SimulatedLock>, open: Microsoft.Extensions.Logging.ILogger<>, by: constructor, given: true, line: 4 } ] }
  - { name: Wheels.Backend.RadioLock, label: RadioLock, form: class, file: RadioLock.cs, line: 7, takes: [ { name: settings, type: Microsoft.Extensions.Configuration.IConfiguration, by: constructor, given: true, line: 7 } ] }
  - { name: Wheels.Shared.IWheels, label: IWheels, form: interface, file: ../Wheels.Shared/IWheels.cs, line: 4 }
  - { name: Wheels.Backend.BookingDesk, label: BookingDesk, form: class, file: BookingDesk.cs, line: 6, takes: [ { name: store, type: Wheels.Backend.IBikeStore, by: constructor, line: 6 }, { name: pricing, type: Wheels.Backend.IPricing, by: constructor, line: 6 }, { name: notifier, type: Wheels.Backend.INotifier, by: constructor, line: 6 }, { name: clock, type: System.TimeProvider, by: constructor, line: 6 } ] }
  - { name: Wheels.Backend.LockKeeper, label: LockKeeper, form: class, file: LockKeeper.cs, line: 4, takes: [ { name: store, type: Wheels.Backend.IBikeStore, by: constructor, line: 4 }, { name: bikeLock, type: Wheels.Backend.IBikeLock, by: constructor, line: 4 }, { name: clock, type: System.TimeProvider, by: constructor, line: 4 } ] }
  - { name: Wheels.Backend.ReturnReminder, label: ReturnReminder, form: class, file: ReturnReminder.cs, line: 4, takes: [ { name: scopes, type: Microsoft.Extensions.DependencyInjection.IServiceScopeFactory, by: constructor, given: true, line: 4 }, { name: notifier, type: Wheels.Backend.INotifier, by: constructor, line: 4 }, { name: clock, type: System.TimeProvider, by: constructor, line: 4 }, { name: bikeStore, type: Wheels.Backend.IBikeStore, by: asked, line: 12 } ] }
  - { name: System.Net.Http.HttpClient, label: HttpClient, form: class }
  - { name: Microsoft.Extensions.Configuration.IConfiguration, label: IConfiguration, form: interface }
  - { name: Microsoft.Extensions.Logging.ILogger<Wheels.Backend.LogNotifier>, label: ILogger<LogNotifier>, form: interface }
  - { name: Microsoft.Extensions.Logging.ILogger<Wheels.Backend.SimulatedLock>, label: ILogger<SimulatedLock>, form: interface }
  - { name: Microsoft.Extensions.DependencyInjection.IServiceScopeFactory, label: IServiceScopeFactory, form: interface }
registrations:
  - { service: System.TimeProvider, type: System.TimeProvider, life: singleton, how: instance, file: Composition.cs, line: 13, code: services.AddSingleton(TimeProvider.System) }
  - { service: Microsoft.Data.Sqlite.SqliteConnection, type: Microsoft.Data.Sqlite.SqliteConnection, life: scoped, how: factory, when: [ { switch: 'settings["Storage"]', values: [ sqlite ] } ], file: Composition.cs, line: 18, code: 'services.AddScoped(_ => new SqliteConnection(settings["Database"]))' }
  - { service: Wheels.Backend.IBikeStore, type: Wheels.Backend.SqliteBikeStore, life: scoped, how: type, when: [ { switch: 'settings["Storage"]', values: [ sqlite ] } ], file: Composition.cs, line: 19, code: "services.AddScoped<IBikeStore, SqliteBikeStore>()" }
  - { service: Wheels.Backend.IBikeStore, type: Wheels.Backend.MemoryBikeStore, life: singleton, how: type, when: [ { switch: 'settings["Storage"]', values: [ Other ] } ], file: Composition.cs, line: 22, code: "services.AddSingleton<IBikeStore, MemoryBikeStore>()" }
  - { service: Wheels.Backend.IPricing, type: Wheels.Backend.FreeForNeighbours, life: singleton, how: type, when: [ { switch: 'settings["Pricing"]', values: [ free ] } ], file: Composition.cs, line: 28, code: "services.AddSingleton<IPricing, FreeForNeighbours>()" }
  - { service: Wheels.Backend.IPricing, type: Wheels.Backend.PricePerHour, life: singleton, how: type, when: [ { switch: 'settings["Pricing"]', values: [ Other ] } ], file: Composition.cs, line: 32, code: "services.AddSingleton<IPricing, PricePerHour>()" }
  - { service: Wheels.Backend.INotifier, type: Wheels.Backend.MailNotifier, life: transient, how: type, when: [ { switch: 'settings["Notices"]', values: [ mail ] } ], file: Composition.cs, line: 37, code: "services.AddHttpClient<INotifier, MailNotifier>()" }
  - { service: Wheels.Backend.INotifier, type: Wheels.Backend.LogNotifier, life: singleton, how: type, when: [ { switch: 'settings["Notices"]', values: [ Other ] } ], file: Composition.cs, line: 41, code: "services.AddSingleton<INotifier, LogNotifier>()" }
  - { service: Wheels.Backend.IBikeLock, type: Wheels.Backend.SimulatedLock, life: singleton, how: type, when: [ { switch: environment.IsDevelopment(), values: [ Yes ] }, { switch: 'settings["Locks"]', values: [ simulated ] } ], file: Composition.cs, line: 46, code: "services.AddSingleton<IBikeLock, SimulatedLock>()" }
  - { service: Wheels.Backend.IBikeLock, type: Wheels.Backend.RadioLock, life: singleton, how: type, when: [ { any: [ [ { switch: environment.IsDevelopment(), values: [ No ] } ], [ { switch: 'settings["Locks"]', values: [ Other ] } ] ] } ], file: Composition.cs, line: 50, code: "services.AddSingleton<IBikeLock, RadioLock>()" }
  - { service: Wheels.Shared.IWheels, type: Wheels.Backend.BookingDesk, life: scoped, how: type, file: Composition.cs, line: 53, code: "services.AddScoped<IWheels, BookingDesk>()" }
  - { service: Wheels.Backend.LockKeeper, type: Wheels.Backend.LockKeeper, life: scoped, how: type, file: Composition.cs, line: 54, code: services.AddScoped<LockKeeper>() }
  - { service: Microsoft.Extensions.Hosting.IHostedService, type: Wheels.Backend.ReturnReminder, life: singleton, how: type, file: Composition.cs, line: 55, code: services.AddHostedService<ReturnReminder>() }
roots:
  - { type: Wheels.Backend.ReturnReminder, note: Hosted service }
switches:
  - { switch: 'settings["Storage"]', label: Storage, code: 'settings["Storage"]', file: Composition.cs, line: 15, values: [ { value: sqlite, label: sqlite }, { value: Other, label: Other } ] }
  - { switch: 'settings["Pricing"]', label: Pricing, code: 'settings["Pricing"]', file: Composition.cs, line: 26, values: [ { value: free, label: free }, { value: Other, label: Other } ] }
  - { switch: 'settings["Notices"]', label: Notices, code: 'settings["Notices"]', file: Composition.cs, line: 35, values: [ { value: mail, label: mail }, { value: Other, label: Other } ] }
  - { switch: environment.IsDevelopment(), label: Development, code: environment.IsDevelopment(), file: Composition.cs, line: 44, values: [ { value: Yes, label: Yes }, { value: No, label: No } ] }
  - { switch: 'settings["Locks"]', label: Locks, code: 'settings["Locks"]', file: Composition.cs, line: 44, values: [ { value: simulated, label: simulated }, { value: Other, label: Other } ] }
notes:
  - { message: What AddGrpcReflection registers is not in this code., file: Composition.cs, line: 12, outside: true }
places: []
