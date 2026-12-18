/* What the parts of the IDE look like while the page waits for its project: grey bars and blocks in the shape of what
   each part will show, so the window stands in its final layout from the first paint and nothing moves when the
   project arrives. They say nothing of a project; only what every window has, a tool window's title, is written. */
import type { VNode } from 'preact';
import { InfinitySpark } from '../tool/shared/infinity-spark.tsx';

/* a grey bar of a width, in pixels or as a part of the width it is in */
const Bar = ({ w, h = 10, round }: { w: number | string; h?: number; round?: boolean }): VNode => (
  <i
    class={'skel-bar' + (round ? ' round' : '')}
    style={{ width: typeof w === 'number' ? w + 'px' : w, height: h + 'px' }}
  />
);

/* a row as a tree draws one: an icon and a name, deeper by depth */
const TreeRow = ({ depth, w }: { depth: number; w: number }): VNode => (
  <div class="skel-row" style={{ paddingLeft: 10 + depth * 16 + 'px' }}>
    <Bar w={14} h={14} />
    <Bar w={w} />
  </div>
);
/* rows of a tree, by their depth and the width of their name */
const TREE: readonly [number, number][] = [
  [0, 120],
  [1, 90],
  [2, 70],
  [3, 150],
  [3, 130],
  [2, 80],
  [3, 110],
  [3, 96],
  [1, 74],
  [1, 88],
  [2, 104],
  [2, 66],
  [1, 92],
];
const Tree = ({ rows = TREE }: { rows?: readonly [number, number][] }): VNode => (
  <div class="skel-tree">
    {rows.map(([depth, w], i) => (
      <TreeRow key={i} depth={depth} w={w} />
    ))}
  </div>
);

/* a heading of a section, as the Toolbox and the Properties have them */
const Heading = ({ w }: { w: number }): VNode => (
  <div class="skel-head">
    <Bar w={w} h={8} />
  </div>
);
/* the header of what a tool window is about: an icon, a name and a kind */
const Subject = (): VNode => (
  <div class="skel-row skel-subject">
    <Bar w={16} h={16} />
    <Bar w={96} h={11} />
    <Bar w={44} h={8} />
  </div>
);

/* the body of each tool window */
const BODIES: Record<string, () => VNode> = {
  explorer: () => (
    <>
      <div class="skel-field">
        <Bar w="100%" h={26} round />
      </div>
      <Tree />
    </>
  ),
  properties: () => (
    <>
      <Subject />
      <Heading w={58} />
      {[64, 40, 22, 34].map((w, i) => (
        <div key={i} class="skel-row skel-pair">
          <Bar w={w} />
          <Bar w={[80, 60, 150, 70][i]} />
        </div>
      ))}
      <Heading w={54} />
      {[72, 58].map((w, i) => (
        <div key={i} class="skel-row skel-pair">
          <Bar w={w} />
          <Bar w={[90, 120][i]} />
        </div>
      ))}
    </>
  ),
  toolbox: () => (
    <>
      <Subject />
      {[38, 44, 40].map((w, i) => (
        <div key={i}>
          <Heading w={w} />
          <div class="skel-grid">
            {[52, 60, 44, 70].slice(0, i === 1 ? 1 : 2).map((v, j) => (
              <div key={j} class="skel-row">
                <Bar w={14} h={14} />
                <Bar w={v} />
              </div>
            ))}
          </div>
        </div>
      ))}
    </>
  ),
  commit: () => (
    <>
      <Tree
        rows={[
          [0, 110],
          [1, 140],
          [1, 120],
          [1, 90],
          [0, 80],
          [1, 130],
        ]}
      />
      <div class="skel-message">
        <Bar w="100%" h={72} round />
        <div class="skel-buttons">
          <Bar w={70} h={24} round />
          <Bar w={110} h={24} round />
        </div>
      </div>
    </>
  ),
  problems: () => (
    <Tree
      rows={[
        [0, 80],
        [1, 220],
        [1, 180],
        [0, 96],
        [1, 200],
      ]}
    />
  ),
  agent: () => (
    <>
      <div class="skel-talk">
        <Bar w="70%" h={36} round />
        <Bar w="84%" h={52} round />
        <Bar w="56%" h={36} round />
      </div>
      <div class="skel-message">
        <Bar w="100%" h={60} round />
      </div>
    </>
  ),
  git: () => (
    <div class="skel-git">
      <div class="skel-git-br">
        <Tree
          rows={[
            [0, 110],
            [0, 44],
            [1, 60],
            [1, 70],
            [2, 90],
            [0, 50],
            [1, 48],
          ]}
        />
      </div>
      <div class="skel-git-log">
        <div class="skel-row skel-git-bar">
          <Bar w={170} h={24} round />
          <Bar w={70} />
          <Bar w={60} />
          <Bar w={60} />
        </div>
        {[300, 360, 260, 330, 220, 280, 310].map((w, i) => (
          <div key={i} class="skel-row skel-commit">
            <Bar w={10} h={10} round />
            <Bar w={w} />
            <span class="skel-gap" />
            <Bar w={76} />
            <Bar w={84} />
          </div>
        ))}
      </div>
      <div class="skel-git-detail">
        <Bar w="80%" h={12} />
        <Bar w="60%" h={12} />
        <Bar w="50%" h={9} />
        <Bar w="70%" h={9} />
      </div>
    </div>
  ),
};

/* a tool window while it waits: its header, with its title, and its body in the shape of what it shows */
export const SkeletonPanel = ({ id, title }: { id: string; title: string }): VNode => (
  <section class="panel skel-part" data-skeleton={id} aria-busy="true">
    <header class="ph">
      <b>{title}</b>
    </header>
    <div class="pb skel-body">{(BODIES[id] ?? BODIES.problems)()}</div>
  </section>
);

/* the title bar: the menus, the project and its branch, and what stands at the right */
export const SkeletonMenus = (): VNode => (
  <span class="skel-part skel-inline">
    {[24, 26, 32, 52, 34, 26, 52, 28].map((w, i) => (
      <Bar key={i} w={w} />
    ))}
    <span class="skel-sp" />
    <Bar w={96} h={14} />
    <Bar w={64} h={14} />
  </span>
);
export const SkeletonRight = (): VNode => (
  <span class="skel-part skel-inline">
    <Bar w={150} h={22} round />
    <Bar w={16} h={16} />
    <Bar w={16} h={16} />
    <Bar w={22} h={22} round />
  </span>
);
/* the tabs, the switch of the views beside them, and the breadcrumbs */
export const SkeletonTabs = (): VNode => (
  <span class="skel-part skel-inline skel-opened">
    {[110, 150, 100].map((w, i) => (
      <span key={i} class="skel-open">
        <Bar w={14} h={14} />
        <Bar w={w} />
      </span>
    ))}
  </span>
);
export const SkeletonModes = (): VNode => <Bar w={200} h={26} round />;
export const SkeletonCrumbs = (): VNode => (
  <span class="skel-part skel-inline">
    <Bar w={14} h={14} />
    <Bar w={100} />
  </span>
);
/* the document: a few cards and the lines between them, in the middle of the surface */
/* the document area shows the waiting splash: the infinity spark, large, in a dark blue with a thin white border
   (Peter, 2026-12-18). Its "please wait" text is left out for now. */
export const SkeletonDocument = (): VNode => (
  <div class="skel-part skel-doc" aria-busy="true">
    <InfinitySpark class="skel-splash" size={128} edge="#ffffff" label="Opening the project" />
  </div>
);
export const SkeletonStatus = (): VNode => (
  <span class="skel-part skel-inline skel-status">
    <Bar w={90} h={9} />
    <span class="skel-sp" />
    {[40, 110, 90, 70, 90].map((w, i) => (
      <Bar key={i} w={w} h={9} />
    ))}
  </span>
);

/* a text that is on its way: grey lines of the widths a text has, where its lines will be. It is no .code: what reads a
   text, a person's walk among them, waits for the text itself */
const LINES = [38, 62, 0, 24, 70, 54, 66, 0, 30, 58, 74, 46, 0, 34, 64, 50];
export const SkeletonLines = (): VNode => (
  <div class="skel-lines" aria-busy="true">
    {LINES.map((w, i) => (
      <div key={i} class="skel-line">
        {w ? <Bar w={w + '%'} h={9} /> : null}
      </div>
    ))}
  </div>
);
