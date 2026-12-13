/* the built pages, each by its path from the folder of the start page: its type, and its bytes in base64 */
declare module 'adp-pages' {
  const pages: Record<string, { type: string; body: string }>;
  export default pages;
}
