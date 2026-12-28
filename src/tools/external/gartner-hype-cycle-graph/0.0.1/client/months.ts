/* The months a hype cycle graph is drawn over: trends start and stop at one, and triggers are at one. */
import { nonZero } from '../../../../../core/platform/present';

/* A month as a number that goes up by one every month, and back as "2027-03". */
export const monthOf = (text: string): number => {
  const [year, month] = text.split('-').map(Number);
  return (nonZero(year) ?? 0) * 12 + (nonZero(month) ?? 1) - 1;
};
export const monthText = (month: number): string =>
  `${Math.floor(month / 12)}-${String((((month % 12) + 12) % 12) + 1).padStart(2, '0')}`;
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/* a month as people write it */
export const monthName = (text: string | number): string => {
  const month = typeof text === 'number' ? text : monthOf(text);
  return `${MONTHS[((month % 12) + 12) % 12]} ${Math.floor(month / 12)}`;
};
/* whether a text is a month as the tools keep one */
export const isMonth = (text: string): boolean => /^\d{4}-(0[1-9]|1[0-2])$/.test(text);
