/* What a picture is added with: the button in the row of the texts, and the page of a text that has no picture yet. */
import type { VNode } from 'preact';
import { ico } from '../../../../ide/ide-symbols/0.0.1/client/public';
import { ACCEPTS, type Adding, usePictures } from './use-adding';
import type { Signs } from './use-signs';

export const FromDisk = ({
  adding: { busy, add },
  locked,
  label,
  main,
}: {
  adding: Adding;
  locked: boolean;
  label: string;
  main?: boolean;
}): VNode => (
  <label
    class={'btn language-signs-add' + (main ? ' pri' : '') + (busy || locked ? ' off' : '')}
    title="Add pictures from this computer. They are copied into the folder of this document."
  >
    {ico('image')} {busy ? 'Adding' : label}
    <input
      type="file"
      multiple
      accept={ACCEPTS}
      aria-label={label}
      disabled={busy || locked}
      onChange={event => {
        const input = event.currentTarget;
        void add(input.files).then(() => {
          /* so that the same file can be chosen once more */
          input.value = '';
        });
      }}
    />
  </label>
);
export const Choose = ({ signs, adding }: { signs: Signs; adding: Adding }): VNode => {
  const paths = usePictures(signs);
  const { text, locked } = signs;
  return (
    <div class="language-signs-choose">
      <h2>Which picture do you want to read?</h2>
      {text?.picture ? <p class="wrong">{text.picture} is not there, or is no picture.</p> : null}
      <p>
        Add a picture from this computer, or drop it here. It is copied into the folder of this document. PNG, JPEG,
        WebP and GIF files can be read.
      </p>
      <FromDisk main adding={adding} locked={locked} label="Add From This Computer" />
      {paths.length ? (
        <>
          <p>Or read one that the project has already:</p>
          <ul>
            {paths.map(path => (
              <li key={path}>
                <button
                  type="button"
                  class="btn"
                  title={path}
                  disabled={locked}
                  onClick={() => {
                    adding.take(path);
                  }}
                >
                  {ico('image')}
                  <span>{path}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  );
};
