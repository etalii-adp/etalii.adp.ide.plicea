using System.Windows;
using System.Windows.Controls;
using System.Windows.Media;
using Atlas.Grid.Network;
using Atlas.Grid.Viewer.Rows;
using Atlas.Grid.Viewer.Samples;
using Atlas.Grid.Viewer.Verdicts;

namespace Atlas.Grid.Viewer;

/// <summary>The window of the viewer: a feeder is chosen, the current is set, and every segment says what it loses.</summary>
public partial class MainWindow : Window
{
    public MainWindow()
    {
        InitializeComponent();
        Feeders.ItemsSource = SampleFeeders.All();
        Feeders.SelectedIndex = 0;
    }

    private void OnFeederChosen(object sender, SelectionChangedEventArgs e) => ShowFeeder();

    private void OnAmpsChanged(object sender, RoutedPropertyChangedEventArgs<double> e) => ShowFeeder();

    /// <summary>Shows the chosen feeder at the chosen current.</summary>
    private void ShowFeeder()
    {
        if (Feeders.SelectedItem is not Feeder feeder || Segments is null)
        {
            return;
        }
        var amps = Amps.Value;
        Segments.ItemsSource = feeder.Segments.Select(segment => SegmentRow.Of(segment, amps)).ToList();
        Totals.Text = $"{feeder.LengthKm:0.00} km, {feeder.Resistance:0.000} Ω, {feeder.LossWatts(amps):0} W lost at {amps:0} A";
        var verdict = FeederVerdict.Of(feeder, amps);
        Verdict.Text = verdict.Text;
        Verdict.Foreground = (Brush)FindResource(verdict.Health.ToString());
    }
}
