/* The text of a file of a tool the program loaded, from where the pages load it (src/core/loader/loaded.ts,
   packageAddress): what the host's page sends of the tool to a guest that agreed to run it. */
export async function toolFile(address: string): Promise<string> {
  const answer = await fetch(address);
  if (!answer.ok) {
    throw new Error('The files of the tool could not be read.');
  }
  return answer.text();
}
