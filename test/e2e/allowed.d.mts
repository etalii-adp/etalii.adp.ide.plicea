/* The types of allowed.mjs, for the test that holds it (test/unit/allowed.test.ts). */
export interface Rule {
  field?: string;
  step?: string;
  why: string;
  both?: string;
  from?: string;
  to?: string;
  either?: string;
  added?: string;
  near?: string;
  by?: number;
  recorded?: string;
  item?: string;
}
export interface Found {
  step: number;
  label: string;
  field?: string;
  a?: string;
  b?: string;
  side?: string;
  meant: Rule[];
}
export function explained(rules: Rule[], a: object[], b: object[]): Found[];
export function forSystem(rules: Rule[], system: string): Rule[];
