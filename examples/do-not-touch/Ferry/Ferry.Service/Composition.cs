using Ferry.Harbour;
using Ferry.Tickets;
using Ferry.Timetable;

namespace Ferry.Service;

/// <summary>Everything the service is put together from.</summary>
public static class Composition
{
    public static IServiceCollection AddFerry(this IServiceCollection services, IConfiguration settings)
    {
        services.AddSingleton(new GaugeAddress(settings["Instruments:Host"] ?? "localhost", settings.GetValue("Instruments:Port", 4001)));
        services.AddSingleton<IGaugeLine, SerialGaugeLine>();

        switch (settings["Gauge"])
        {
            case "radar":
                services.AddSingleton<IDepthGauge, RadarGauge>();
                break;
            case "float":
            default:
                services.AddSingleton<IDepthGauge, FloatGauge>();
                break;
        }

        if (settings["Notices"] == "mail")
        {
            services.AddSingleton(new MailList(settings.GetSection("MailList").Get<string[]>() ?? []));
            services.AddSingleton<INotices, MailNotices>();
        }
        else
        {
            services.AddSingleton<FaxMachine>();
            services.AddSingleton<INotices, FaxNotices>();
        }

        if (settings["Tickets"] == "file")
        {
            services.AddSingleton(new TicketFolder(settings["TicketFolder"] ?? "."));
            services.AddSingleton<ITicketStore, FileTicketStore>();
        }
        else
        {
            services.AddSingleton<ITicketStore, MemoryTicketStore>();
        }

        services.AddSingleton<TextWriter>(Console.Out);
        services.AddSingleton<IHarbours, ChartedHarbours>();
        services.AddSingleton<Fleet>();
        services.AddSingleton<IWindReport, BuoyWind>();
        services.AddSingleton<WindLimit>();
        services.AddSingleton<DepthCheck>();
        services.AddSingleton<ITimetable, PrintedTimetable>();
        services.AddSingleton<DepartureDesk>();
        services.AddSingleton<FareTable>();
        services.AddSingleton<IFares, SummerFares>();
        services.AddSingleton<TicketNumbers>();
        services.AddSingleton<TicketDesk>();
        services.AddSingleton<RefundDesk>();
        services.AddHostedService<MorningRound>();
        return services;
    }
}
