language: csharp
read: 2026-12-27
files: 17
types:
  - { name: System.TimeProvider, label: TimeProvider, form: abstract }
  - { name: Wheels.Shared.IWheels, label: IWheels, form: interface, file: ../Wheels.Shared/IWheels.cs, line: 4 }
  - { name: Wheels.Frontend.RestWheels, label: RestWheels, form: class, file: RestWheels.cs, line: 7, takes: [ { name: http, type: System.Net.Http.HttpClient, by: constructor, given: true, line: 7 } ] }
  - { name: Wheels.Frontend.GrpcWheels, label: GrpcWheels, form: class, file: GrpcWheels.cs, line: 8, takes: [ { name: client, type: WheelsService.WheelsServiceClient, by: constructor, line: 8 } ] }
  - { name: Wheels.Frontend.DemoWheels, label: DemoWheels, form: class, file: DemoWheels.cs, line: 6 }
  - { name: Wheels.Frontend.IShelf, label: IShelf, form: interface, file: IShelf.cs, line: 6 }
  - { name: Wheels.Frontend.CachedShelf, label: CachedShelf, form: class, file: CachedShelf.cs, line: 7, takes: [ { name: wheels, type: Wheels.Shared.IWheels, by: constructor, line: 7 }, { name: cache, type: Microsoft.Extensions.Caching.Memory.IMemoryCache, by: constructor, given: true, line: 7 } ] }
  - { name: Wheels.Frontend.LiveShelf, label: LiveShelf, form: class, file: LiveShelf.cs, line: 6, takes: [ { name: wheels, type: Wheels.Shared.IWheels, by: constructor, line: 6 } ] }
  - { name: Wheels.Frontend.INotices, label: INotices, form: interface, file: INotices.cs, line: 4 }
  - { name: Wheels.Frontend.QuietNotices, label: QuietNotices, form: class, file: QuietNotices.cs, line: 4 }
  - { name: Wheels.Frontend.PageNotices, label: PageNotices, form: class, file: PageNotices.cs, line: 4 }
  - { name: Wheels.Frontend.BookingForm, label: BookingForm, form: class, file: BookingForm.cs, line: 6, takes: [ { name: wheels, type: Wheels.Shared.IWheels, by: constructor, line: 6 }, { name: notices, type: Wheels.Frontend.INotices, by: constructor, line: 6 }, { name: clock, type: System.TimeProvider, by: constructor, line: 6 } ] }
  - { name: System.Net.Http.HttpClient, label: HttpClient, form: class }
  - { name: WheelsService.WheelsServiceClient, label: WheelsServiceClient, form: unknown }
  - { name: Microsoft.Extensions.Caching.Memory.IMemoryCache, label: IMemoryCache, form: interface }
registrations:
  - { service: System.TimeProvider, type: System.TimeProvider, life: singleton, how: instance, file: Composition.cs, line: 13, code: services.AddSingleton(TimeProvider.System) }
  - { service: Wheels.Shared.IWheels, type: Wheels.Frontend.RestWheels, life: transient, how: type, when: [ { switch: 'settings["Transport"]', values: [ rest ] } ], file: Composition.cs, line: 18, code: 'services.AddHttpClient<IWheels, RestWheels>(http => http.BaseAddress = new Uri(settings["Backend"]!))' }
  - { service: Wheels.Shared.IWheels, type: Wheels.Frontend.GrpcWheels, life: scoped, how: type, when: [ { switch: 'settings["Transport"]', values: [ grpc ] } ], file: Composition.cs, line: 22, code: "services.AddScoped<IWheels, GrpcWheels>()" }
  - { service: Wheels.Shared.IWheels, type: Wheels.Frontend.DemoWheels, life: singleton, how: type, when: [ { switch: 'settings["Transport"]', values: [ demo, Other ] } ], file: Composition.cs, line: 25, code: "services.AddSingleton<IWheels, DemoWheels>()" }
  - { service: Wheels.Frontend.IShelf, type: Wheels.Frontend.CachedShelf, life: scoped, how: type, when: [ { switch: 'settings["Shelf"]', values: [ cached ] }, { switch: 'settings["Transport"]', values: [ rest, grpc, Other ] } ], file: Composition.cs, line: 31, code: "services.AddScoped<IShelf, CachedShelf>()" }
  - { service: Wheels.Frontend.IShelf, type: Wheels.Frontend.LiveShelf, life: scoped, how: type, when: [ { any: [ [ { switch: 'settings["Shelf"]', values: [ Other ] } ], [ { switch: 'settings["Transport"]', values: [ demo ] } ] ] } ], file: Composition.cs, line: 35, code: "services.AddScoped<IShelf, LiveShelf>()" }
  - { service: Wheels.Frontend.INotices, type: Wheels.Frontend.QuietNotices, life: scoped, how: type, when: [ { switch: 'settings["Notices"]', values: [ quiet ] } ], file: Composition.cs, line: 40, code: "services.AddScoped<INotices, QuietNotices>()" }
  - { service: Wheels.Frontend.INotices, type: Wheels.Frontend.PageNotices, life: scoped, how: type, when: [ { switch: 'settings["Notices"]', values: [ Other ] } ], file: Composition.cs, line: 44, code: "services.AddScoped<INotices, PageNotices>()" }
  - { service: Wheels.Frontend.BookingForm, type: Wheels.Frontend.BookingForm, life: scoped, how: type, file: Composition.cs, line: 47, code: services.AddScoped<BookingForm>() }
roots: []
switches:
  - { switch: 'settings["Transport"]', label: Transport, code: 'settings["Transport"]', file: Composition.cs, line: 15, values: [ { value: rest, label: rest }, { value: grpc, label: grpc }, { value: demo, label: demo }, { value: Other, label: Other } ] }
  - { switch: 'settings["Shelf"]', label: Shelf, code: 'settings["Shelf"]', file: Composition.cs, line: 29, values: [ { value: cached, label: cached }, { value: Other, label: Other } ] }
  - { switch: 'settings["Notices"]', label: Notices, code: 'settings["Notices"]', file: Composition.cs, line: 38, values: [ { value: quiet, label: quiet }, { value: Other, label: Other } ] }
notes:
  - { message: What AddGrpcClient registers is not in this code., file: Composition.cs, line: 21, outside: true }
places: []
