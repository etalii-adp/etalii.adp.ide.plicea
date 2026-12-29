namespace Ward;

/// <summary>The file of one patient, read once and meant to be gone after one alarm.</summary>
public sealed class PatientFile(IRecords records) : IPatientFile
{
    private readonly Lazy<string> _name = new(records.WhoIsInBed);

    public string Name => _name.Value;
}
