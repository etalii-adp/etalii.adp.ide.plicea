namespace Atlas.Grid.Planning;

/// <summary>The first year a feeder is too small, and the segment that has to be replaced by then.</summary>
public sealed record UpgradePlan(string Feeder, string Segment, int Year, double PeakAmps);
