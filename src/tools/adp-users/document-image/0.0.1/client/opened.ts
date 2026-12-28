/* What the image's tool is made of beside what it draws (opened.tsx) and the canvas it is worked with on (stage.ts): reading
   and writing the picture file, the ways to work, what the buttons, the keys and a right click do, saving a copy in
   another format, and the Properties of what is drawn on it. */
import {
  type Doing,
  type MenuEntry,
  type Presence,
  type PropSwatches,
  type Shown,
  type Tool,
  type ToolHost,
  type ToolboxGroup,
  selectEntry,
  slid,
  toolBy,
  typed,
} from '../../../../../core/client/portal/tool/kit';
import { MOST_SHARED, type Mark, type MarkKind, REDUCED } from '../document';
import { COLOURS, COLOUR_NAMES, MARK_LABELS, changeMark, isColour, removeMarks } from './operations';
import { CROP } from './stage';
import { type Making, type NoPicture, type Picture, type Session, sessionNow, sessionOf } from './sessions';
import type { VNode } from 'preact';
import { MEDIA_TYPES, imageInfo, jpegParts, keptOf } from '../../../../libraries/library-image/0.0.1/client/public';
import { earlierImage } from '../format/earlier';
import { base64Of, bytesOf } from '../../../../../core/platform/texts/base64';
import { fileOf } from './drawn';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import { nonEmpty, nth, present } from '../../../../../core/platform/present';

/* what a collaboration of the document lets the tool ask and say, as the page's host has it */
export interface Together {
  offer: () => MenuEntry | null;
  presence: () => Presence | null;
  watch: (changed: () => void) => () => void;
  report: (what: Doing) => void;
  follow: (id: string | null) => void;
}
/* the document as the page hands it over: the picture file, as one text in base64 */
export interface ImageFile {
  text: string;
}
export type ImageShown = Shown<ImageFile> & { together?: Together };

export const MARK_ICONS: Readonly<Record<MarkKind, string>> = {
  box: 'shape-box',
  oval: 'shape-oval',
  arrow: 'shape-arrow',
  pen: 'pen',
  text: 'text',
};
const drawing = (kind: MarkKind, key: string, hint: string) =>
  ({ id: kind, label: MARK_LABELS[kind], icon: MARK_ICONS[kind], colour: 'orange', key, hint }) as const;
/* the ways to work, as the Toolbox shows them; a way that draws is called by the kind of what it draws */
export const WAYS: readonly ToolboxGroup[] = [
  {
    title: 'Tools',
    entries: [
      selectEntry(
        'Click what is drawn to select it, or drag a frame around several; drag it or its handles to change it',
      ),
      { id: CROP, label: 'Crop', icon: 'crop', colour: 'blue', key: 'C', hint: 'Drag a box over what is to be left' },
    ],
  },
  {
    title: 'Draw',
    entries: [
      drawing('box', 'R', 'Drag from one corner to the other; hold Shift for a square'),
      drawing('oval', 'E', 'Drag from one corner to the other; hold Shift for a circle'),
      drawing('arrow', 'A', 'Drag from where it starts to what it points at'),
      drawing('pen', 'P', 'Draw a line by hand'),
      drawing('text', 'T', 'Click where the text starts and type'),
    ],
  },
];

/* the colour something new is drawn in: the one that was chosen last */
const COLOUR_KEPT = 'image-colour';
export const colourKept = (host: ToolHost): string => {
  const kept = host.shell.looked(COLOUR_KEPT);
  return typeof kept === 'string' && isColour(kept) ? kept : COLOURS.red;
};

/* the colours of what is selected: all of it is given the one that is chosen */
function coloursFor(
  host: ToolHost,
  marks: ReadonlyArray<{ readonly id: string; readonly colour: string }>,
  session: Session,
  locked: boolean,
): PropSwatches {
  const [first] = marks;
  return {
    swatch: first?.colour ?? '',
    swatches: COLOUR_NAMES.map(
      name => [COLOURS[name], nth(name, 0).toUpperCase() + name.slice(1), COLOURS[name]] as const,
    ),
    differs: marks.some(mark => mark.colour !== present(first, 'first').colour),
    lock: locked,
    set: colour => {
      host.shell.look(COLOUR_KEPT, colour);
      session.change(to => {
        for (const { id } of marks) {
          changeMark(to, id, { colour });
        }
      }, 'Colour drawing');
    },
  };
}

/* what is drawn on the image that is open */
const marksNow = (host: ToolHost): readonly Mark[] => sessionNow(host.shell.document())?.worked?.doc.marks ?? [];

/* the tool, drawn with the component of its template (opened.tsx), which hands it in */
export const viewWith = ({ ImageView }: { ImageView: (props: ImageShown) => VNode }): Tool =>
  toolBy(host =>
    host.shell.editor<ImageFile>({
      text: true,
      View: given =>
        ImageView({
          ...given,
          together: {
            offer: () => host.collaboration.offer(given.item),
            presence: () => host.collaboration.presence(given.item),
            watch: changed => host.collaboration.watch(given.item, changed),
            report: what => {
              host.collaboration.report(given.item, what);
            },
            follow: id => {
              host.collaboration.follow(given.item, id);
            },
          },
        }),
      empty: () => ({ text: '' }),
      ways: WAYS,
      selection: {
        all: () => marksNow(host).map(mark => mark.id),
        remove: (_file, elements) => {
          /* the change puts the picture into its file itself: the text it is handed is left as it is */
          sessionNow(host.shell.document())?.change(doc => {
            removeMarks(doc, elements);
          }, 'Remove drawings');
        },
        several: (_file, elements, { locked, item }) => {
          const session = sessionNow(item);
          return [
            session && [
              'Drawings',
              [
                [
                  'Colour',
                  coloursFor(
                    host,
                    marksNow(host).filter(mark => elements.includes(mark.id)),
                    session,
                    locked || !!session.fixed,
                  ),
                ],
              ],
            ],
          ];
        },
      },
      sheet: (_file, element, { locked: held, item }) => {
        const session = sessionNow(item);
        const mark = session?.worked?.doc.marks.find(one => one.id === element);
        if (!session || !mark) {
          return null;
        }
        const locked = held || !!session.fixed;
        const set = (to: Partial<Omit<Mark, 'id' | 'kind'>>): void => {
          session.change(
            changed => {
              changeMark(changed, element, to);
            },
            'Change drawing',
            `${element} ${Object.keys(to).join()}`,
          );
        };
        return {
          icon: MARK_ICONS[mark.kind],
          colour: 'orange',
          title: nonEmpty(mark.text?.split('\n')[0]) ?? MARK_LABELS[mark.kind],
          subtitle: `Drawn on ${item.name}`,
          groups: [
            [
              MARK_LABELS[mark.kind],
              [
                ...(mark.text === undefined
                  ? []
                  : ([
                      [
                        'Text',
                        {
                          ...typed(
                            mark.text,
                            text => {
                              if (text.trim()) {
                                set({ text });
                              }
                            },
                            locked,
                          ),
                          long: true,
                        },
                      ],
                    ] as const)),
                ['Colour', coloursFor(host, [mark], session, locked)],
                ...(mark.size === undefined
                  ? []
                  : ([
                      [
                        'Letters',
                        slid(
                          mark.size,
                          4,
                          Math.max(200, Math.ceil(mark.size * 2)),
                          1,
                          size => {
                            const by = size / (mark.size ?? size);
                            set({ size, width: mark.width * by, height: mark.height * by });
                          },
                          locked,
                          { unit: ' px' },
                        ),
                      ],
                    ] as const)),
                ...(mark.line === undefined
                  ? []
                  : ([
                      [
                        'Line',
                        slid(
                          mark.line,
                          1,
                          Math.max(40, Math.ceil(mark.line * 2)),
                          1,
                          line => {
                            set({ line });
                          },
                          locked,
                          { unit: ' px' },
                        ),
                      ],
                    ] as const)),
                ...(mark.kind === 'box' || mark.kind === 'oval'
                  ? ([
                      [
                        'Filled',
                        {
                          ...typed(
                            mark.filled ? 'true' : '',
                            filled => {
                              set({ filled: filled === 'true' });
                            },
                            locked,
                          ),
                          tick: true,
                        },
                      ],
                    ] as const)
                  : []),
              ].map(row => [...row]) as never,
            ],
            !locked && [
              'Change',
              [
                [
                  '',
                  {
                    action: 'Remove',
                    icon: 'x',
                    run: () => {
                      session.change(to => {
                        removeMarks(to, [element]);
                      }, 'Remove drawing');
                    },
                  },
                ],
              ],
            ],
          ],
        };
      },
    }),
  );

/* ---- the picture file -------------------------------------------------------------------------------------------- */

/* the picture some bytes hold, decoded by the browser */
export async function pictureIn(bytes: Uint8Array): Promise<Picture | NoPicture> {
  const info = imageInfo(bytes);
  if (!info) {
    const image = earlierImage(bytes);
    return image ? { is: 'earlier', image } : { is: bytes.length ? 'unknown' : 'empty' };
  }
  const picture = new Image();
  /* kept for as long as the page is open, since a picture that moves is read from it again and again */
  picture.src = URL.createObjectURL(new Blob([bytes as BlobPart], { type: MEDIA_TYPES[info.format] }));
  try {
    await picture.decode();
  } catch {
    URL.revokeObjectURL(picture.src);
    return { is: 'broken' };
  }
  return { bytes, info, picture, kept: keptOf(bytes), reduced: info.format === 'jpeg' && isReduced(bytes) };
}
const isReduced = (bytes: Uint8Array): boolean =>
  [...jpegParts(bytes)].some(
    ({ mark, at, length }) => mark === 0xfe && new TextDecoder().decode(bytes.subarray(at, at + length)) === REDUCED,
  );
const making: Making = {
  read: text => pictureIn(bytesOf(text)),
  write: async worked => base64Of(await fileOf(worked, worked.format)),
};

/* The image of an item, with its file as it is now, drawn again whenever what shows of it is another. */
export function useSession({ host, item, doc, together }: ImageShown, refused: () => void): Session {
  const session = sessionOf(host, item, making);
  const [, again] = useState(0);
  const text = doc?.text ?? '';
  const onRefused = useRef(refused);
  onRefused.current = refused;
  useEffect(
    () =>
      session.watch(no => {
        again(count => count + 1);
        if (no) {
          onRefused.current();
        }
      }),
    [session],
  );
  /* a page that is a guest's offers no sharing of its own, and sends what it changes to the host */
  const guest = !!together?.presence() && !together.offer();
  useLayoutEffect(() => {
    session.most = guest ? MOST_SHARED : Infinity;
    session.see(host, item, text);
  }, [session, text, guest]);
  return session;
}

/* what the page says of a file it cannot show as a picture */
export const NONE: Readonly<Record<NoPicture['is'], string>> = {
  empty: 'This file is empty. Drop a picture here, or choose one from this computer.',
  unknown: 'This file is no PNG, JPEG, BMP or GIF picture, whatever its name says.',
  broken: 'This picture is damaged, and cannot be shown.',
  earlier:
    'This image was made with an earlier version of this tool, which kept what was drawn beside the picture. Make a picture file of it to go on working on it.',
};
