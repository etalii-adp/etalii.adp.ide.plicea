namespace Ward;

public sealed class NursePager(IRadio radio) : IPager
{
    public void Send(string message) => radio.Say("nurses", message);
}
