/* A .NET project, as its tool reads it: the text of its .csproj file as it is, which library-dotnet reads into its
   properties and references whenever it is shown or checked, and changes by splices, so that what Visual Studio, Rider
   or a person wrote around them stays as it was. */
export interface CsprojBox {
  text: string;
}
