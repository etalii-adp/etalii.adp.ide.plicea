/* Opens a website in the person's own browser: in a tab of the browser that shows Plicea, and from the program on a
   computer in the system's browser, which the desktop app hands every address that is not its own. Plicea is given
   nothing back of it: the website does not learn where it was opened from. */
export function openInBrowser(url: string): void {
  window.open(url, '_blank', 'noopener,noreferrer');
}
