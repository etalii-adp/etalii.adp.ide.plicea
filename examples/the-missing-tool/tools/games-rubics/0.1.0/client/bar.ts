/* The bar under the cube: how far the solution is, and how fast it goes. The slider goes by doublings, so that half as
   fast and twice as fast are equally far from the middle. */
export const SLOWEST = -2;
export const FASTEST = 2;
export const slideOf = (speed: number): number => Math.log2(speed);
export const speedOf = (slide: number): number => {
  const speed = 2 ** slide;
  /* close to the middle it is just as fast as it is taught */
  return Math.abs(slide) < 0.12 ? 1 : Math.round(speed * 100) / 100;
};
export const speedSaid = (speed: number): string => `${speed < 1 ? speed.toFixed(2) : speed.toFixed(1)}×`;
