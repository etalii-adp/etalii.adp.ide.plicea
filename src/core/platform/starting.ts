/* What the starters of the tools share. */

/* a month some months from this one, as a timeline writes it */
export const month = (ahead: number): string => {
  const now = new Date();
  const at = new Date(now.getFullYear(), now.getMonth() + ahead, 1);
  return `${at.getFullYear()}-${String(at.getMonth() + 1).padStart(2, '0')}`;
};
