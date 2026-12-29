language: csharp
read: 2026-12-29
files: 12
types:
  - { name: Ward.AlarmDesk, label: AlarmDesk, form: class, file: AlarmDesk.cs, line: 4, takes: [ { name: monitor, type: Ward.IHeartMonitor, by: constructor, line: 4 }, { name: patient, type: Ward.IPatientFile, by: constructor, line: 4 }, { name: pager, type: Ward.IPager, by: constructor, line: 4 } ] }
  - { name: Ward.IHeartMonitor, label: IHeartMonitor, form: interface, file: IHeartMonitor.cs, line: 3 }
  - { name: Ward.BedsideMonitor, label: BedsideMonitor, form: class, file: BedsideMonitor.cs, line: 4, takes: [ { name: radio, type: Ward.IRadio, by: constructor, line: 4 } ] }
  - { name: Ward.IRadio, label: IRadio, form: interface, file: IRadio.cs, line: 3 }
  - { name: Ward.WardRadio, label: WardRadio, form: class, file: WardRadio.cs, line: 6 }
  - { name: Ward.IPager, label: IPager, form: interface, file: IPager.cs, line: 3 }
  - { name: Ward.NursePager, label: NursePager, form: class, file: NursePager.cs, line: 3, takes: [ { name: radio, type: Ward.IRadio, by: constructor, line: 3 } ] }
  - { name: Ward.IPatientFile, label: IPatientFile, form: interface, file: IPatientFile.cs, line: 3 }
  - { name: Ward.PatientFile, label: PatientFile, form: class, file: PatientFile.cs, line: 4, takes: [ { name: records, type: Ward.IRecords, by: constructor, line: 4 } ] }
  - { name: Ward.IRecords, label: IRecords, form: interface, file: IRecords.cs, line: 3 }
  - { name: Ward.HospitalRecords, label: HospitalRecords, form: class, file: HospitalRecords.cs, line: 4 }
registrations:
  - { service: Ward.AlarmDesk, type: Ward.AlarmDesk, life: singleton, how: type, file: Program.cs, line: 5, code: builder.Services.AddSingleton<AlarmDesk>() }
  - { service: Ward.IHeartMonitor, type: Ward.BedsideMonitor, life: singleton, how: type, file: Program.cs, line: 6, code: "builder.Services.AddSingleton<IHeartMonitor, BedsideMonitor>()" }
  - { service: Ward.IRadio, type: Ward.WardRadio, life: singleton, how: type, file: Program.cs, line: 7, code: "builder.Services.AddSingleton<IRadio, WardRadio>()" }
  - { service: Ward.IPager, type: Ward.NursePager, life: transient, how: type, file: Program.cs, line: 8, code: "builder.Services.AddTransient<IPager, NursePager>()" }
  - { service: Ward.IPatientFile, type: Ward.PatientFile, life: scoped, how: type, file: Program.cs, line: 9, code: "builder.Services.AddScoped<IPatientFile, PatientFile>()" }
  - { service: Ward.IRecords, type: Ward.HospitalRecords, life: scoped, how: type, file: Program.cs, line: 10, code: "builder.Services.AddScoped<IRecords, HospitalRecords>()" }
roots: []
switches: []
notes: []
places: []
