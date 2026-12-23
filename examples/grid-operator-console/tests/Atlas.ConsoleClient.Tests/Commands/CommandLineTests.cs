using Atlas.ConsoleClient.Commands;

namespace Atlas.ConsoleClient.Tests.Commands;

public class CommandLineTests
{
    [Fact]
    public void Words_and_options_are_told_apart()
    {
        var line = CommandLine.Parse(["elm-street-4", "--hours", "12"]);
        Assert.Equal("elm-street-4", line.Word);
        Assert.Equal(12, line.Number("hours", 24, 168));
    }

    [Fact]
    public void An_option_that_was_not_typed_is_what_it_is_otherwise()
    {
        Assert.Equal(24, CommandLine.Parse([]).Number("hours", 24, 168));
    }

    [Theory]
    [InlineData("0")]
    [InlineData("169")]
    [InlineData("many")]
    public void A_number_out_of_its_range_is_refused(string hours)
    {
        var line = CommandLine.Parse(["--hours", hours]);
        var problem = Assert.Throws<FormatException>(() => line.Number("hours", 24, 168));
        Assert.Contains(hours, problem.Message);
    }

    [Fact]
    public void An_option_without_a_value_is_refused()
    {
        Assert.Throws<FormatException>(() => CommandLine.Parse(["--region"]));
    }
}
