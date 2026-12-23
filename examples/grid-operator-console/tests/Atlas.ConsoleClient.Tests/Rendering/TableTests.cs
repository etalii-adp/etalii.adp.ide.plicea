using Atlas.ConsoleClient.Rendering;

namespace Atlas.ConsoleClient.Tests.Rendering;

public class TableTests
{
    [Fact]
    public void Numbers_are_set_to_the_right()
    {
        var table = new Table("Feeder", "Customers");
        table.Add("Harbour 1", "90");
        table.Add("Mill 2", "1,240");
        var output = new StringWriter { NewLine = "\n" };
        table.WriteTo(output);
        Assert.Equal("Feeder     Customers\nHarbour 1         90\nMill 2         1,240\n", output.ToString());
    }

    [Theory]
    [InlineData(5, 10, 20)]
    [InlineData(10, 10, 40)]
    [InlineData(1, 0, 0)]
    public void A_bar_is_as_long_as_its_part_of_the_most(double value, double most, int length)
    {
        Assert.Equal(length, Bar.Of(value, most).Length);
    }
}
