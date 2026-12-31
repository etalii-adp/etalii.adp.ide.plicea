import type { VNode } from 'preact';
import { optionColor, type OptionTagProps } from './option-tag';

/**
 * An option, drawn as a rounded tag in its color. The color is a class, not a value: the
 * stylesheet maps each of the ten names to its theme token, so a tag follows the theme and a
 * file can never smuggle a color of its own in.
 */
export function OptionTag({ label, color }: OptionTagProps): VNode {
  return <span class={`table-option-tag table-option-${optionColor(color)}`}>{label}</span>;
}
