using Atlas.Grid.Desktop.Forms;
using Atlas.Grid.Desktop.Samples;

namespace Atlas.Grid.Desktop;

internal static class Program
{
    /// <summary>Opens the feeder calculator.</summary>
    [STAThread]
    private static void Main()
    {
        ApplicationConfiguration.Initialize();
        Application.Run(new FeederForm(SampleFeeders.Harbour()));
    }
}
