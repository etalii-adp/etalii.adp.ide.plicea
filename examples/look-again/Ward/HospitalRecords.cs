namespace Ward;

/// <summary>The patients of this made-up ward; each alarm is of the next bed.</summary>
public sealed class HospitalRecords : IRecords
{
    private static readonly string[] _beds = ["Mrs Hill", "Mr Baker", "Ms Lund"];
    private static int _alarms = -1;

    public string WhoIsInBed() => _beds[(Interlocked.Increment(ref _alarms) & int.MaxValue) % _beds.Length];
}
