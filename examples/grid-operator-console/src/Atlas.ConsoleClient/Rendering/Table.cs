namespace Atlas.ConsoleClient.Rendering;

/// <summary>Rows of text in columns as wide as what they hold; a column of numbers is set to the right.</summary>
public sealed class Table(params string[] headings)
{
    private readonly List<string[]> _rows = [];

    public void Add(params string[] cells)
    {
        if (cells.Length != headings.Length)
        {
            throw new ArgumentException($"A row has {headings.Length} cells, not {cells.Length}.", nameof(cells));
        }

        _rows.Add(cells);
    }

    public void WriteTo(TextWriter writer)
    {
        var columns = Enumerable.Range(0, headings.Length).ToList();
        var widths = columns.ConvertAll(column => _rows.Append(headings).Max(row => row[column].Length));
        var numbers = columns.ConvertAll(column => _rows.Count > 0 && _rows.All(row => IsNumber(row[column])));
        foreach (var row in _rows.Prepend(headings))
        {
            var cells = columns.Select(column =>
                numbers[column] ? row[column].PadLeft(widths[column]) : row[column].PadRight(widths[column]));
            writer.WriteLine(string.Join("  ", cells).TrimEnd());
        }
    }

    private static bool IsNumber(string cell) => cell.Length > 0 && cell.All(c => char.IsDigit(c) || c is '.' or ',' or ':');
}
