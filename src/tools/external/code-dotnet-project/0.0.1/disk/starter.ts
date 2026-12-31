/* What a new .NET project starts with: where a person adds one, a console application, as `dotnet new console`
   writes its project file, which shows what the designer is for; where the agent adds one, a class library, the
   structure of a project with nothing it starts, which the agent makes what it needs. */

export const newExampleFile = (): string => newCsproj('console');
export const newEmptyFile = (): string => newCsproj('classlib');

/* What a new project file holds, as `dotnet new classlib`, `console`, `winforms` and `xunit` write it. */
/** The kinds of project a new project file is made as. */
export type NewProjectKind = 'classlib' | 'console' | 'winforms' | 'xunit';
/* The text of a new .csproj of a kind (console, class library, WinForms and the like), for a framework. */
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
  if (kind === 'xunit') {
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
  }
  lines.push('', '</Project>', '');
  return lines.join('\n');
}
