namespace Atlas.Platform;

/// <summary>Thrown when a service of the platform does not answer, or answers with something that cannot be read.</summary>
public sealed class PlatformException(string message, Exception inner) : Exception(message, inner);
