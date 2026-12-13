/* What the About dialog shows: the point cloud of the start page beside what is said of this Plicea (about.ts). */
import type { VNode } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { pictureCloud } from '../../splash/pictures';

/* each picture shows for a few seconds here: the dialog is read, not watched */
const HOLD = 3500;
/* a small cloud has fewer points, or they run together */
const POINTS = 900;

const Cloud = (): VNode => {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const cloud = pictureCloud(canvas.current!, HOLD, POINTS);
    return () => cloud.stop();
  }, []);
  return (
    <canvas
      ref={canvas}
      class="about-cloud"
      role="img"
      aria-label="Plicea's picture: scattered data silos that turn into one consistent structure, and then into a handshake between a person and a machine"
    />
  );
};

/* what the About dialog says, a line at a time, in the order it shows them */
export interface AboutFacts {
  version: string;
  built: string;
  runtime: string;
  storage: string;
}

export const AboutBody = ({ facts, openSource }: { facts: AboutFacts; openSource: string }): VNode => (
  <div class="about">
    <Cloud />
    <div class="about-text">
      <h3>Plicea {facts.version}</h3>
      <p>{facts.built}</p>
      <p>Where every context unfolds</p>
      <p>
        Runtime: {facts.runtime}
        <br />
        Storage: {facts.storage}
      </p>
      <p class="about-own">
        Powered by{' '}
        <a href={openSource} target="_blank" rel="noopener">
          open-source software
        </a>
        <br />
        Copyright © 2026 Peter Vrenken
      </p>
    </div>
  </div>
);
