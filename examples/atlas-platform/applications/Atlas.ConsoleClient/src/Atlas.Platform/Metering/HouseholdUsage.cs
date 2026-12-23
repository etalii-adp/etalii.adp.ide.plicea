namespace Atlas.Platform.Metering;

/// <summary>What a household used, summed from the readings of its meter.</summary>
public sealed record HouseholdUsage(string Household, long WattHours, int Readings)
{
    public double KilowattHours => WattHours / 1000.0;
}
