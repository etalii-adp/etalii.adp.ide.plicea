namespace Ward;

public interface IRadio
{
    string Listen(string channel);

    void Say(string channel, string text);
}
