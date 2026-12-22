using System.Globalization;
using Atlas.Grid.Desktop.Figures;
using Atlas.Grid.Network;

namespace Atlas.Grid.Desktop.Forms;

/// <summary>A small calculator of a feeder: its segments, the current through it, and what that current loses and leaves.</summary>
internal sealed class FeederForm : Form
{
    private readonly Feeder _feeder;
    private readonly NumericUpDown _amps = new() { Minimum = 0, Maximum = 1000, Increment = 10, Value = 180, Width = 120 };
    private readonly Label _resistance = new() { AutoSize = true };
    private readonly Label _losses = new() { AutoSize = true };
    private readonly Label _headroom = new() { AutoSize = true };

    public FeederForm(Feeder feeder)
    {
        _feeder = feeder;
        Text = $"Atlas · {feeder.Name}";
        Width = 520;
        Height = 380;

        var segments = new ListView { View = View.Details, Dock = DockStyle.Top, Height = 150, FullRowSelect = true };
        segments.Columns.Add("Segment", 220);
        segments.Columns.Add("km", 60);
        segments.Columns.Add("Ω/km", 70);
        segments.Columns.Add("Rated A", 80);
        foreach (var segment in feeder.Segments)
        {
            segments.Items.Add(new ListViewItem(
            [
                segment.Name,
                segment.LengthKm.ToString("0.0", CultureInfo.CurrentCulture),
                segment.OhmsPerKm.ToString("0.000", CultureInfo.CurrentCulture),
                segment.RatedAmps.ToString("0", CultureInfo.CurrentCulture),
            ]));
        }

        var panel = new FlowLayoutPanel { Dock = DockStyle.Fill, FlowDirection = FlowDirection.TopDown, Padding = new Padding(12) };
        panel.Controls.Add(new Label { Text = "Current (A)", AutoSize = true });
        panel.Controls.Add(_amps);
        panel.Controls.Add(_resistance);
        panel.Controls.Add(_losses);
        panel.Controls.Add(_headroom);

        Controls.Add(panel);
        Controls.Add(segments);

        _amps.ValueChanged += (_, _) => ShowFigures();
        ShowFigures();
    }

    private void ShowFigures()
    {
        var amps = (double)_amps.Value;
        _resistance.Text = $"Resistance: {_feeder.Resistance:0.000} Ω over {_feeder.LengthKm:0.0} km";
        _losses.Text = $"Losses: {PowerFormat.Text(_feeder.LossWatts(amps), PowerUnit.Kilowatt)}";
        _headroom.Text = _feeder.IsOverloaded(amps)
            ? $"Overloaded by {-_feeder.Headroom(amps):0} A at {_feeder.Weakest?.Name}"
            : $"Headroom: {_feeder.Headroom(amps):0} A";
        _headroom.ForeColor = _feeder.IsOverloaded(amps) ? Color.Firebrick : Color.SeaGreen;
    }
}
