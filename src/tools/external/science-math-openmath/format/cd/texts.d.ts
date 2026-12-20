/* a content dictionary (.ocd) or a signature file (.sts), imported as its text */
declare module '*.ocd' {
  const text: string;
  export default text;
}
declare module '*.sts' {
  const text: string;
  export default text;
}
