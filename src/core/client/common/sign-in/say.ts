/* What a step of signing in answers, under the fields it is of; kind says whether it is waiting or refusing. */
export function say(target: HTMLElement, text: string, kind: '' | 'wait' | 'bad' = ''): void {
  target.textContent = text;
  target.classList.toggle('wait', kind === 'wait');
  target.classList.toggle('bad', kind === 'bad');
  target.hidden = !text;
}
