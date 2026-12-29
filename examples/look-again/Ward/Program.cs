using Ward;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddSingleton<AlarmDesk>();
builder.Services.AddSingleton<IHeartMonitor, BedsideMonitor>();
builder.Services.AddSingleton<IRadio, WardRadio>();
builder.Services.AddTransient<IPager, NursePager>();
builder.Services.AddScoped<IPatientFile, PatientFile>();
builder.Services.AddScoped<IRecords, HospitalRecords>();

var app = builder.Build();
app.MapPost("/alarms", (AlarmDesk desk) => desk.Raise());
app.Run();
