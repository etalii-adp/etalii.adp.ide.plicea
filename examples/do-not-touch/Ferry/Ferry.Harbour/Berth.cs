namespace Ferry.Harbour;

/// <summary>A place where a ferry lies, with the depth the chart gives for it, in metres.</summary>
public sealed record Berth(string Harbour, string Name, decimal ChartedDepth);
