/* What a new solution or project file holds, as `dotnet new sln --format slnx`, `dotnet new classlib`, `console`,
   `winforms` and `xunit` write them: plain text, so that the starters of the .NET tools (their disk/ folders) take
   them without the reader of XML. */

/** A solution file with the solution folders named, as /src/. */
export const newSolutionFile = (folders: readonly string[] = []): string =>
  ['<Solution>', ...folders.map(name => `  <Folder Name="${name}" />`), '</Solution>', ''].join('\n');

/** The kinds of project a new project file is made as. */
export type NewProjectKind = 'classlib' | 'console' | 'winforms' | 'xunit';
export function newCsproj(kind: NewProjectKind, framework = 'net10.0'): string {
  const windows = kind === 'winforms';
  const properties = [
    ...(kind === 'console' ? ['<OutputType>Exe</OutputType>'] : []),
    ...(windows ? ['<OutputType>WinExe</OutputType>'] : []),
    `<TargetFramework>${framework}${windows ? '-windows' : ''}</TargetFramework>`,
    '<Nullable>enable</Nullable>',
    ...(windows ? ['<UseWindowsForms>true</UseWindowsForms>'] : []),
    '<ImplicitUsings>enable</ImplicitUsings>',
    ...(kind === 'xunit' ? ['<IsPackable>false</IsPackable>'] : []),
  ];
  const lines = [
    '<Project Sdk="Microsoft.NET.Sdk">',
    '',
    '  <PropertyGroup>',
    ...properties.map(one => `    ${one}`),
    '  </PropertyGroup>',
  ];
  if (kind === 'xunit')
    lines.push(
      '',
      '  <ItemGroup>',
      '    <PackageReference Include="coverlet.collector" Version="6.0.4" />',
      '    <PackageReference Include="Microsoft.NET.Test.Sdk" Version="17.14.1" />',
      '    <PackageReference Include="xunit" Version="2.9.3" />',
      '    <PackageReference Include="xunit.runner.visualstudio" Version="3.1.4" />',
      '  </ItemGroup>',
      '',
      '  <ItemGroup>',
      '    <Using Include="Xunit" />',
      '  </ItemGroup>',
    );
  lines.push('', '</Project>', '');
  return lines.join('\n');
}
