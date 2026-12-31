/* What a new file of central package versions starts with, as `dotnet new packagesprops` writes one: the versions are
   managed centrally, and none is said yet. A person and the agent start alike: the designer says how the first package
   is added, and takes in the versions the projects beside it say themselves. */
export const newEmptyFile = (): string =>
  [
    '<Project>',
    '  <PropertyGroup>',
    '    <ManagePackageVersionsCentrally>true</ManagePackageVersionsCentrally>',
    '  </PropertyGroup>',
    '</Project>',
    '',
  ].join('\n');
export const newExampleFile = newEmptyFile;
