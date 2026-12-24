/* The file a tool without a kind keeps of an item it was added to (ToolNamed.keeps), as the diagram of the dependencies of
   a folder or of a C# file: .dependencies.adp in a folder, and program.dependencies.adp beside program.cs. The page, the
   service and the tool itself name it alike, so its name is made here. */

/** The name of the file kept of an item: of a file by its name on disk, and of a folder, which has none here. */
export const keptFileOf = (file: string | undefined, ending: string): string =>
  (file ?? '').replace(/(?<=.)\.[^.]*$/, '') + ending;
