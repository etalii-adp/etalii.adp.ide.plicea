/* The features of a map: dragging them, what is selected, and what the others look at. */
import {
  type DeepReadonly,
  type Presence,
  REVEAL,
  SELECT,
  addsToSelection,
  follow,
  idsOf,
  pickedOf,
  still,
  toggled,
} from '../../../../../../core/client/portal/tool/kit';
import { useEffect, useLayoutEffect, useRef, useState } from 'preact/hooks';
import {
  type DrawnLayer,
  type Feature,
  MOST_ID,
  type MapAt,
  type MapEdit,
  type MapTogether,
  swallowClick,
} from '../map';
import type { Geometry, Position } from '../../geojson';
import { ERASE, moved } from '../../draw';
import { nth } from '../../../../../../core/platform/present';
import { toPlace } from '../../geo';
import type { PlaneView } from './plane-view';

/** What the other parts of the page take from here. */
export interface PlaneFeatures {
  readonly dragging: (
    event: PointerEvent,
    element: string,
    of: Feature,
    to: (dx: number, dy: number, at: Position) => Geometry | null,
  ) => void;
  readonly mark: (
    layer: DrawnLayer,
    feature: Feature,
  ) => {
    state: string;
    is: {
      'data-el': string;
      'data-item'?: string | undefined;
      onClick: (event: MouseEvent) => void;
      onPointerDown?: ((event: PointerEvent) => void) | undefined;
    };
  };
  readonly ids: string[];
  readonly isLive: (element: string, feature: Feature) => boolean;
  readonly drawnFeature: (layer: DrawnLayer, feature: Feature) => Feature;
  readonly shaped: {
    element: string;
    feature: DeepReadonly<Feature>;
  } | null;
  readonly shared: Presence | null;
  readonly boxOfElement: (element: string) => { x: number; y: number; width: number; height: number } | null;
  readonly drawn: DrawnLayer[];
}

/* what it is handed */
interface PlaneFeaturesGiven {
  readonly edit: MapEdit | undefined;
  readonly several: boolean;
  readonly pick: (element: string) => void;
  readonly picked: string;
  readonly layers: readonly DrawnLayer[];
  readonly together: MapTogether | undefined;
  readonly zoomed: ((zoom: number) => void) | undefined;
  readonly move: (where: MapAt | null) => void;
}

/** The features of a map: dragging them, what is selected, and what the others look at. */
export function usePlaneFeatures(
  { edit, several, pick, picked, layers, together, zoomed, move }: PlaneFeaturesGiven,
  { sketch, finish, sketched, hover, placeOf, show, stay, way, shown, live, point, middle, room }: PlaneView,
): PlaneFeatures {
  /* the keys while a line or an area is being drawn: Enter finishes it, Backspace takes its last place back and Escape
     stops it */
  useLayoutEffect(() => {
    if (!sketch.length) {
      return;
    }
    const key = (event: KeyboardEvent): void => {
      if (event.target instanceof HTMLElement && event.target.closest('input, textarea, select, [contenteditable]')) {
        return;
      }
      if (event.key === 'Enter') {
        finish();
      } else if (event.key === 'Escape') {
        sketched([]);
        hover(null);
      } else if (event.key === 'Backspace') {
        sketched(sketch.slice(0, -1));
      } else {
        return;
      }
      event.preventDefault();
      event.stopPropagation();
    };
    window.addEventListener('keydown', key, true);
    return () => {
      window.removeEventListener('keydown', key, true);
    };
  });
  /* Dragging a feature that can be changed, or a corner of it: the feature is drawn where the pointer has it, and what
     it is once let go is what it becomes. A press that does not move is a click. */
  const dragging = (
    event: PointerEvent,
    element: string,
    of: Feature,
    to: (dx: number, dy: number, at: Position) => Geometry | null,
  ): void => {
    if (event.button || !edit) {
      return;
    }
    event.stopPropagation();
    let made: Geometry | null = null;
    follow(event, event.currentTarget as HTMLElement, {
      move: (dx, dy, at) => {
        if (!made && still(dx, dy)) {
          return;
        }
        made = to(dx, dy, placeOf(at));
        if (made) {
          show({ element, geometry: made, of });
        }
      },
      up: () => {
        const geometry = made;
        if (!geometry) {
          return;
        }
        swallowClick();
        stay();
        /* the feature is drawn as it was dragged until the document has it anew */
        edit.reshape(element, geometry);
      },
      cancel: () => {
        show(null);
      },
    });
  };
  /* how a feature is told apart: what it is called as an element, whether it is marked or not what is looked for,
     and what a click on it asks for */
  const mark = (
    layer: DrawnLayer,
    feature: Feature,
  ): {
    state: string;
    is: {
      'data-el': string;
      'data-item'?: string | undefined;
      onClick: (event: MouseEvent) => void;
      onPointerDown?: ((event: PointerEvent) => void) | undefined;
    };
  } => {
    const element = `${layer.key}.${feature.id}`;
    const changes = !!edit && edit.can(layer.key);
    return {
      state: (ids.includes(element) ? ' on' : '') + (layer.faded?.has(feature.id) ? ' faded' : ''),
      is: {
        'data-el': element,
        'data-item': layer.item?.(feature),
        onClick: event => {
          if (way === ERASE && changes) {
            edit.erase(element);
          } else if (several && addsToSelection(event)) {
            pick(pickedOf(toggled(ids, element)));
          } else {
            pick(element);
          }
        },
        ...(changes && way === SELECT
          ? {
              onPointerDown: (event: PointerEvent) => {
                dragging(event, element, feature, (dx, dy) =>
                  moved(feature.geometry as Geometry, dx, dy, shown?.zoom ?? 0),
                );
              },
            }
          : {}),
      },
    };
  };
  /* what is selected, and a feature as it is drawn: where it is dragged, there */
  const ids = idsOf(picked);
  const isLive = (element: string, feature: Feature): boolean => live?.element === element && live.of === feature;
  const drawnFeature = (layer: DrawnLayer, feature: Feature): Feature =>
    live && isLive(`${layer.key}.${feature.id}`, feature) ? { ...feature, geometry: live.geometry } : feature;
  /* the one feature that is selected, where it can be reshaped: a line or an area of a layer that can be changed */
  const shaped = (() => {
    if (!edit || way !== SELECT || ids.length !== 1) {
      return null;
    }
    for (const layer of layers) {
      if (!nth(ids, 0).startsWith(`${layer.key}.`) || !edit.can(layer.key)) {
        continue;
      }
      const feature = layer.features.find(one => `${layer.key}.${one.id}` === ids[0]);
      if (feature && feature.geometry.type !== 'Point') {
        return { element: nth(ids, 0), feature };
      }
    }
    return null;
  })();
  /* While it is shared: where this page looks and what it selected are told the others, and a page that follows another
     goes where that one looks. */
  const [, again] = useState(0);
  const watched = !!together;
  useEffect(
    () =>
      together?.watch(() => {
        again(times => times + 1);
      }),
    [watched],
  );
  const shared = together?.presence() ?? null;
  const looks = shown ? `${shown.at[0]},${shown.at[1]},${shown.zoom}` : '';
  useEffect(() => {
    if (shared && shown) {
      together?.report({ view: { x: shown.at[0], y: shown.at[1], zoom: shown.zoom } });
    }
  }, [looks, !!shared]);
  const zoomShown = shown?.zoom;
  useEffect(() => {
    if (zoomShown !== undefined) {
      zoomed?.(zoomShown);
    }
  }, [zoomShown]);
  const selected = ids.filter(id => id.length <= MOST_ID).join('\n');
  useEffect(() => {
    if (shared) {
      together?.report({ selection: selected ? selected.split('\n') : [] });
    }
  }, [selected, !!shared]);
  const followed = shared?.following?.view;
  useEffect(() => {
    if (followed) {
      move({ at: [followed.x, followed.y], zoom: followed.zoom });
    }
  }, [followed?.x, followed?.y, followed?.zoom]);
  /* the box, in the room of the map, of what another selected */
  const boxOfElement = (element: string): { x: number; y: number; width: number; height: number } | null => {
    for (const layer of layers) {
      for (const feature of layer.features) {
        if (`${layer.key}.${feature.id}` !== element) {
          continue;
        }
        const { geometry } = feature;
        const places =
          geometry.type === 'Point'
            ? [geometry.coordinates]
            : geometry.type === 'LineString'
              ? geometry.coordinates
              : geometry.coordinates.flat();
        const points = places.map(point);
        if (!points.length) {
          return null;
        }
        const xs = points.map(one => one.x);
        const ys = points.map(one => one.y);
        const [x, y] = [Math.min(...xs), Math.min(...ys)];
        return { x: x - 4, y: y - 4, width: Math.max(...xs) - x + 8, height: Math.max(...ys) - y + 8 };
      }
    }
    return null;
  };
  /* a feature that is to be brought into view (REVEAL, as Link opens the map for one): the map is moved so that it is in
     the middle, where it is not in the middle half of the map already */
  const panBy = useRef<(dx: number, dy: number) => void>(() => undefined);
  panBy.current = (dx, dy) => {
    if (shown) {
      move({ at: toPlace(middle.x - dx, middle.y - dy, shown.zoom), zoom: shown.zoom });
    }
  };
  useEffect(() => {
    const at = room.current;
    if (!at) {
      return;
    }
    const reveal = (event: Event): void => {
      event.preventDefault();
      const box = at.getBoundingClientRect();
      const on = (event.target as Element).getBoundingClientRect();
      const inMiddle =
        on.left >= box.left + box.width / 4 &&
        on.right <= box.right - box.width / 4 &&
        on.top >= box.top + box.height / 4 &&
        on.bottom <= box.bottom - box.height / 4;
      if (!inMiddle) {
        panBy.current(
          box.left + box.width / 2 - (on.left + on.width / 2),
          box.top + box.height / 2 - (on.top + on.height / 2),
        );
      }
    };
    at.addEventListener(REVEAL, reveal);
    return () => {
      at.removeEventListener(REVEAL, reveal);
    };
  }, []);
  /* the first layer is drawn last, over the others */
  const drawn = [...layers].reverse();
  return { dragging, mark, ids, isLive, drawnFeature, shaped, shared, boxOfElement, drawn };
}
