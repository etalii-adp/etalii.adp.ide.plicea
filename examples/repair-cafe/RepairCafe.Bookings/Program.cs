using RepairCafe.Bookings;

var builder = WebApplication.CreateBuilder(args);
var services = builder.Services;

services.AddSingleton<IClock, SystemClock>();
services.AddScoped<IBookingDesk, BookingDesk>();
services.AddTransient<IMatcher, SkillMatcher>();

// every rule is asked, one after the other
services.AddScoped<IBookingRule, NoGasAppliances>();
services.AddScoped<IBookingRule, TwoThingsPerVisit>();

switch (builder.Configuration["Storage"])
{
    case "sqlite":
        services.AddScoped<Database>();
        services.AddScoped<IRepairStore, SqliteRepairStore>();
        break;
    default:
        services.AddSingleton<IRepairStore, MemoryRepairStore>();
        break;
}

if (builder.Environment.IsDevelopment())
{
    services.AddSingleton<INotifier, ConsoleNotifier>();
}
else
{
    services.AddSingleton<INotifier, TextMessageNotifier>();
}

services.AddSingleton<Reminders>();
services.AddTransient<CsvExport>();

var app = builder.Build();

app.MapPost("/bookings", (Booking booking, IBookingDesk desk) => desk.Book(booking));
app.MapPost("/reminders", (Reminders reminders) => reminders.SendForToday());

app.Run();
