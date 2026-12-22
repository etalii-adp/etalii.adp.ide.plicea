namespace Atlas.Grid.Metering;

/// <summary>What is told of every reading a meter takes.</summary>
public delegate void ReadingTaken(IMeter meter, Reading reading);

/// <summary>A meter on a feeder.</summary>
public interface IMeter
{
    string Id { get; }

    /// <summary>The last reading, where one was taken.</summary>
    Reading? Last { get; }

    event ReadingTaken? Taken;
}
