namespace Atlas.Grid.Monitoring;

/// <summary>Where alerts go: a control room, a log, a phone.</summary>
public interface IAlertSink
{
    void Raise(Alert alert);
}
