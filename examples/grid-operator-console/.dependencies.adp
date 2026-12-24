language: csharp
read: 2026-12-24
files: 29
types:
  - { name: Program, label: Program, form: program, file: src/Atlas.ConsoleClient/Program.cs, line: 3, takes: [ { name: commandRunner, type: Atlas.ConsoleClient.Commands.CommandRunner, by: asked, line: 24 } ] }
  - { name: System.TimeProvider, label: TimeProvider, form: abstract }
  - { name: Atlas.Platform.Forecasting.LoadForecast, label: LoadForecast, form: class, file: src/Atlas.Platform/Forecasting/LoadForecast.cs, line: 7, takes: [ { name: history, type: System.Collections.Generic.IReadOnlyList<Atlas.Platform.Forecasting.LoadPoint>, open: System.Collections.Generic.IReadOnlyList<>, by: constructor, value: true, line: 7 } ] }
  - { name: Atlas.Platform.Outages.IOutageSource, label: IOutageSource, form: interface, file: src/Atlas.Platform/Outages/IOutageSource.cs, line: 4 }
  - { name: Atlas.Platform.Outages.HttpOutageSource, label: HttpOutageSource, form: class, file: src/Atlas.Platform/Outages/HttpOutageSource.cs, line: 4, takes: [ { name: http, type: System.Net.Http.HttpClient, by: constructor, given: true, line: 4 } ] }
  - { name: Atlas.Platform.Metering.IUsageSource, label: IUsageSource, form: interface, file: src/Atlas.Platform/Metering/IUsageSource.cs, line: 4 }
  - { name: Atlas.Platform.Metering.HttpUsageSource, label: HttpUsageSource, form: class, file: src/Atlas.Platform/Metering/HttpUsageSource.cs, line: 4, takes: [ { name: http, type: System.Net.Http.HttpClient, by: constructor, given: true, line: 4 } ] }
  - { name: Atlas.Platform.Outages.SampleOutageSource, label: SampleOutageSource, form: class, file: src/Atlas.Platform/Outages/SampleOutageSource.cs, line: 4 }
  - { name: Atlas.Platform.Metering.SampleUsageSource, label: SampleUsageSource, form: class, file: src/Atlas.Platform/Metering/SampleUsageSource.cs, line: 4 }
  - { name: Atlas.ConsoleClient.Journals.IJournal, label: IJournal, form: interface, file: src/Atlas.ConsoleClient/Journals/IJournal.cs, line: 4 }
  - { name: Atlas.ConsoleClient.Journals.FileJournal, label: FileJournal, form: class, file: src/Atlas.ConsoleClient/Journals/FileJournal.cs, line: 6, takes: [ { name: clock, type: System.TimeProvider, by: constructor, line: 6 } ] }
  - { name: Atlas.ConsoleClient.Journals.NoJournal, label: NoJournal, form: class, file: src/Atlas.ConsoleClient/Journals/NoJournal.cs, line: 4 }
  - { name: Atlas.ConsoleClient.Commands.ICommand, label: ICommand, form: interface, file: src/Atlas.ConsoleClient/Commands/ICommand.cs, line: 4 }
  - { name: Atlas.ConsoleClient.Commands.OverviewCommand, label: OverviewCommand, form: class, file: src/Atlas.ConsoleClient/Commands/OverviewCommand.cs, line: 8, takes: [ { name: outages, type: Atlas.Platform.Outages.IOutageSource, by: constructor, line: 8 }, { name: usage, type: Atlas.Platform.Metering.IUsageSource, by: constructor, line: 8 }, { name: forecast, type: Atlas.Platform.Forecasting.LoadForecast, by: constructor, line: 8 } ] }
  - { name: Atlas.ConsoleClient.Commands.OutagesCommand, label: OutagesCommand, form: class, file: src/Atlas.ConsoleClient/Commands/OutagesCommand.cs, line: 7, takes: [ { name: source, type: Atlas.Platform.Outages.IOutageSource, by: constructor, line: 7 } ] }
  - { name: Atlas.ConsoleClient.Commands.UsageCommand, label: UsageCommand, form: class, file: src/Atlas.ConsoleClient/Commands/UsageCommand.cs, line: 7, takes: [ { name: source, type: Atlas.Platform.Metering.IUsageSource, by: constructor, line: 7 } ] }
  - { name: Atlas.ConsoleClient.Commands.ForecastCommand, label: ForecastCommand, form: class, file: src/Atlas.ConsoleClient/Commands/ForecastCommand.cs, line: 7, takes: [ { name: forecast, type: Atlas.Platform.Forecasting.LoadForecast, by: constructor, line: 7 } ] }
  - { name: Atlas.ConsoleClient.Commands.CommandRunner, label: CommandRunner, form: class, file: src/Atlas.ConsoleClient/Commands/CommandRunner.cs, line: 8, takes: [ { name: commands, type: Atlas.ConsoleClient.Commands.ICommand, by: constructor, many: true, line: 8 }, { name: output, type: System.IO.TextWriter, by: constructor, line: 8 }, { name: errors, type: System.IO.TextWriter, by: constructor, line: 8 }, { name: Journal, type: Atlas.ConsoleClient.Journals.IJournal, by: property, line: 15 } ] }
  - { name: System.IO.TextWriter, label: TextWriter, form: abstract }
  - { name: System.Net.Http.HttpClient, label: HttpClient, form: class }
registrations:
  - { service: System.TimeProvider, type: System.TimeProvider, life: singleton, how: instance, file: src/Atlas.ConsoleClient/Composition.cs, line: 16, code: services.AddSingleton(TimeProvider.System) }
  - { service: Atlas.Platform.Forecasting.LoadForecast, type: Atlas.Platform.Forecasting.LoadForecast, life: singleton, how: instance, file: src/Atlas.ConsoleClient/Composition.cs, line: 17, code: services.AddSingleton(new LoadForecast(SampleLoad.Week)) }
  - { service: Atlas.Platform.Outages.IOutageSource, type: Atlas.Platform.Outages.HttpOutageSource, life: transient, how: type, when: [ { switch: args.Contains("--live"), values: [ Yes ] } ], file: src/Atlas.ConsoleClient/Composition.cs, line: 22, code: 'services.AddHttpClient<IOutageSource, HttpOutageSource>(client => Reach(client, settings, "Outages"))' }
  - { service: Atlas.Platform.Metering.IUsageSource, type: Atlas.Platform.Metering.HttpUsageSource, life: transient, how: type, when: [ { switch: args.Contains("--live"), values: [ Yes ] } ], file: src/Atlas.ConsoleClient/Composition.cs, line: 23, code: 'services.AddHttpClient<IUsageSource, HttpUsageSource>(client => Reach(client, settings, "Meters"))' }
  - { service: Atlas.Platform.Outages.IOutageSource, type: Atlas.Platform.Outages.SampleOutageSource, life: singleton, how: type, when: [ { switch: args.Contains("--live"), values: [ No ] } ], file: src/Atlas.ConsoleClient/Composition.cs, line: 27, code: "services.AddSingleton<IOutageSource, SampleOutageSource>()" }
  - { service: Atlas.Platform.Metering.IUsageSource, type: Atlas.Platform.Metering.SampleUsageSource, life: singleton, how: type, when: [ { switch: args.Contains("--live"), values: [ No ] } ], file: src/Atlas.ConsoleClient/Composition.cs, line: 28, code: "services.AddSingleton<IUsageSource, SampleUsageSource>()" }
  - { service: Atlas.ConsoleClient.Journals.IJournal, type: Atlas.ConsoleClient.Journals.FileJournal, life: singleton, how: type, when: [ { switch: 'settings["Journal"]', values: [ file ] } ], file: src/Atlas.ConsoleClient/Composition.cs, line: 34, code: "services.AddSingleton<IJournal, FileJournal>()" }
  - { service: Atlas.ConsoleClient.Journals.IJournal, type: Atlas.ConsoleClient.Journals.NoJournal, life: singleton, how: type, when: [ { switch: 'settings["Journal"]', values: [ Other ] } ], file: src/Atlas.ConsoleClient/Composition.cs, line: 37, code: "services.AddSingleton<IJournal, NoJournal>()" }
  - { service: Atlas.ConsoleClient.Commands.ICommand, type: Atlas.ConsoleClient.Commands.OverviewCommand, life: transient, how: type, file: src/Atlas.ConsoleClient/Composition.cs, line: 42, code: "services.AddTransient<ICommand, OverviewCommand>()" }
  - { service: Atlas.ConsoleClient.Commands.ICommand, type: Atlas.ConsoleClient.Commands.OutagesCommand, life: transient, how: type, file: src/Atlas.ConsoleClient/Composition.cs, line: 43, code: "services.AddTransient<ICommand, OutagesCommand>()" }
  - { service: Atlas.ConsoleClient.Commands.ICommand, type: Atlas.ConsoleClient.Commands.UsageCommand, life: transient, how: type, file: src/Atlas.ConsoleClient/Composition.cs, line: 44, code: "services.AddTransient<ICommand, UsageCommand>()" }
  - { service: Atlas.ConsoleClient.Commands.ICommand, type: Atlas.ConsoleClient.Commands.ForecastCommand, life: transient, how: type, file: src/Atlas.ConsoleClient/Composition.cs, line: 45, code: "services.AddTransient<ICommand, ForecastCommand>()" }
  - { service: Atlas.ConsoleClient.Commands.CommandRunner, type: Atlas.ConsoleClient.Commands.CommandRunner, life: transient, how: factory, gives: { Journal: { service: Atlas.ConsoleClient.Journals.IJournal }, output: { type: System.IO.TextWriter }, errors: { type: System.IO.TextWriter } }, file: src/Atlas.ConsoleClient/Composition.cs, line: 46, code: "services.AddTransient(provider => new CommandRunner([.. provider.GetServices<ICommand>()], Console.Out, Console.Error) { Journal = provider.GetRequiredService<IJournal>(), })" }
roots:
  - { type: Program, note: Where the program begins }
switches:
  - { switch: args.Contains("--live"), label: Live, code: args.Contains("--live"), values: [ { value: Yes, label: Yes }, { value: No, label: No } ], file: src/Atlas.ConsoleClient/Program.cs, line: 22 }
  - { switch: 'settings["Journal"]', label: Journal, code: 'settings["Journal"]', values: [ { value: file, label: file }, { value: Other, label: Other } ], file: src/Atlas.ConsoleClient/Composition.cs, line: 31 }
notes: []
places: []
