/* How wide a text is drawn, near enough to give it a box, on either side: a page draws with it, and the service lays out
   with it what a page would. */

/** So much for each character and so much around them, and no wider than most. */
export const widthOf = (text: string, each = 7.3, around = 28, most = 280): number =>
  Math.min(most, Math.round(text.length * each + around));
