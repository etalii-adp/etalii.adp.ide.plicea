/* What the reporting tools may use of this library beside its designer (client/public.ts): a report as every format of
   one is read, its data, its expressions, its charts and its pages, the splices its text is changed by, and what the
   services of the tools are made of (backend/). */
export * from './model/values';
export * from './model/expression';
export * from './model/data';
export * from './model/report';
export * from './model/format';
export * from './model/compose';
export * from './chart/kinds';
export * from './chart/data';
export { drawn, rowsSaid } from './chart/draw';
export { inkOn } from './chart/draw-parts';
export type { Shape } from './chart/frame';
export * from './layout/text';
export * from './layout/dress';
export * from './format/markup';
export * from './backend/public';
