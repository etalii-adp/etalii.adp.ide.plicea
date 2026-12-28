using Ferry.Service;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddFerry(builder.Configuration);

var app = builder.Build();
app.UseDefaultFiles();
app.UseStaticFiles();
app.MapFerry();
app.Run();
