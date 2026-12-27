using Wheels.Backend;

var builder = WebApplication.CreateBuilder(args);
builder.Services.AddBackend(builder.Configuration, builder.Environment);

var app = builder.Build();
app.MapRest();
app.MapGrpcService<WheelsGrpc>();
app.MapGrpcReflectionService();
app.Run();
