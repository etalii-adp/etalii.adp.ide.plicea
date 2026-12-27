using Wheels.Frontend;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddFrontend(builder.Configuration);

var app = builder.Build();
app.UseAntiforgery();
app.MapRazorComponents<App>();
app.Run();
