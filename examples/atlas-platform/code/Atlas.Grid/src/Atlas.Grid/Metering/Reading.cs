namespace Atlas.Grid.Metering;

/// <summary>The current a meter read at a moment.</summary>
public readonly record struct Reading(string Meter, DateTimeOffset At, double Amps, ReadingQuality Quality = ReadingQuality.Measured);
