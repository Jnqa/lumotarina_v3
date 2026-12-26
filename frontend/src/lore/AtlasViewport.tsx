import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import type { PointerEvent } from 'react';
import OpenSeadragon from 'openseadragon';
import { markIcons, markTypes } from './atlas';
import type { Mark, World } from './atlas';

const tileBase = import.meta.env.VITE_MAP_TILES_BASE_URL || 'https://7871309f-1cc3-4e52-b3e7-0092c8fa743f.selstorage.ru/maps/map-tiles';
const sources = {
  noktarina: { type: 'image', url: '/lore/Noktarina.jpg', buildPyramid: false },
  lumotarina: `${tileBase}/Lumotarina/Lumotarina.dzi`,
};
type Position = Pick<Mark, 'x' | 'y'>;
type Bounds = { left: number; right: number; top: number; bottom: number };

function overlaps(a: Bounds, b: Bounds) {
  return a.left < b.right && a.right > b.left && a.top < b.bottom && a.bottom > b.top;
}

type Props = {
  world: World;
  marks: Mark[];
  selected: Mark | null;
  focus: Mark | null;
  draft: Mark | null;
  placing: boolean;
  onPlace: (position: Position) => void;
  onSelect: (mark: Mark) => void;
  onDrag: (position: Position) => void;
};

export default function AtlasViewport({ world, marks, selected, focus, draft, placing, onPlace, onSelect, onDrag }: Props) {
  const element = useRef<HTMLDivElement>(null);
  const viewerRef = useRef<OpenSeadragon.Viewer | null>(null);
  const nodes = useRef(new Map<string, HTMLButtonElement>());
  const paint = useRef(() => {});
  const place = useRef<((position: Position) => void) | null>(null);
  const [scale, setScale] = useState(100);
  const displayedScale = useRef(100);
  const [status, setStatus] = useState<'loading' | 'ready' | 'failed'>('loading');
  const [retry, setRetry] = useState(0);
  const dragging = useRef<{ pointer: number; offsetX: number; offsetY: number } | null>(null);

  function imagePosition(pixel: OpenSeadragon.Point, clamp = false): Position | null {
    const viewer = viewerRef.current;
    const item = viewer?.world.getItemAt(0);
    if (!viewer || !item) return null;
    const point = item.viewportToImageCoordinates(viewer.viewport.pointFromPixel(pixel, true), true);
    const size = item.getContentSize();
    const x = point.x / size.x;
    const y = point.y / size.y;
    if (clamp) return { x: Math.min(1, Math.max(0, x)), y: Math.min(1, Math.max(0, y)) };
    return x >= 0 && x <= 1 && y >= 0 && y <= 1 ? { x, y } : null;
  }

  useLayoutEffect(() => {
    place.current = placing ? onPlace : null;
    const focusedId = draft?.id ?? selected?.id;
    const ordered = (draft ? [...marks.filter(mark => mark.id !== draft.id), draft] : marks).slice()
      .sort((a, b) => Number(b.id === focusedId) - Number(a.id === focusedId)
        || a.minZoom - b.minZoom || a.id.localeCompare(b.id));

    paint.current = () => {
      const viewer = viewerRef.current;
      const item = viewer?.world.getItemAt(0);
      if (!viewer || !item || !element.current) return;
      const { viewport } = viewer;
      const size = item.getContentSize();
      const { clientWidth, clientHeight } = element.current;
      const zoom = Math.round(viewport.getZoom(true) / viewport.getHomeZoom() * 100);
      if (displayedScale.current !== zoom) {
        displayedScale.current = zoom;
        setScale(zoom);
      }
      const occupied: Bounds[] = [];
      const layout = ordered.map(mark => {
        const node = nodes.current.get(mark.id);
        if (!node) return null;
        const forced = mark.id === focusedId;
        if (!forced && mark.minZoom > zoom) return { node, visible: false };
        const pixel = viewport.pixelFromPoint(item.imageToViewportCoordinates(mark.x * size.x, mark.y * size.y, true), true);
        if (pixel.x < -8 || pixel.x > clientWidth + 8 || pixel.y < -8 || pixel.y > clientHeight + 8) {
          return { node, visible: false };
        }
        const halfWidth = node.offsetWidth / 2;
        const halfHeight = node.offsetHeight / 2;
        const bounds = {
          left: pixel.x - halfWidth - 4, right: pixel.x + halfWidth + 4,
          top: pixel.y - halfHeight - 3, bottom: pixel.y + halfHeight + 3,
        };
        const visible = forced || !occupied.some(other => overlaps(bounds, other));
        if (visible) occupied.push(bounds);
        return { node, visible, pixel };
      });
      for (const entry of layout) {
        if (!entry) continue;
        const { node, visible, pixel } = entry;
        if (node.inert === visible) node.inert = !visible;
        if (node.classList.contains('is-visible') !== visible) node.classList.toggle('is-visible', visible);
        if (pixel) node.style.transform = `translate3d(${pixel.x}px,${pixel.y}px,0) translate(-50%,-50%)`;
      }
    };
    paint.current();
  }, [marks, draft, selected, placing, onPlace, status]);

  useEffect(() => {
    if (!element.current) return;
    const viewer = OpenSeadragon({
      element: element.current,
      showNavigationControl: false,
      drawer: 'canvas',
      visibilityRatio: 0.8,
      constrainDuringPan: true,
      minZoomImageRatio: 1,
      animationTime: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 0.35,
      gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: false, flickEnabled: true, scrollToZoom: true },
      gestureSettingsTouch: { clickToZoom: false, dblClickToZoom: false, flickEnabled: true, pinchToZoom: true },
    });
    viewerRef.current = viewer;
    const viewport: OpenSeadragon.Viewport & Pick<OpenSeadragon.ViewportOptions, 'maxZoomLevel'> = viewer.viewport;
    viewer.addHandler('open', () => {
      if (world === 'noktarina') {
        // Place the art in the original map's pixel coordinates so the base still anchors every mark.
        const bounds = viewer.world.getItemAt(0).imageToViewportRectangle(0, 1120, 640, 384);
        viewer.addTiledImage({
          tileSource: { type: 'image', url: '/lore/Noktarina-Natvik.webp', buildPyramid: false },
          fitBounds: bounds,
        });
      }
      viewport.maxZoomLevel = viewport.getHomeZoom() * 10;
      setStatus('ready');
      paint.current();
    });
    viewer.addHandler('open-failed', () => setStatus('failed'));
    viewer.addHandler('update-viewport', () => paint.current());
    viewer.addHandler('resize', () => {
      viewport.maxZoomLevel = viewport.getHomeZoom() * 10;
      paint.current();
    });
    viewer.addHandler('canvas-click', event => {
      if (!event.quick || !place.current) return;
      const position = imagePosition(event.position);
      if (position) place.current(position);
    });
    viewer.open(sources[world] as unknown as OpenSeadragon.TileSourceSpecifier);
    return () => {
      viewerRef.current = null;
      viewer.destroy();
    };
  }, [world, retry]);

  useEffect(() => {
    const viewer = viewerRef.current;
    const item = viewer?.world.getItemAt(0);
    if (status !== 'ready' || !focus || !viewer || !item) return;
    const size = item.getContentSize();
    const center = item.imageToViewportCoordinates(focus.x * size.x, focus.y * size.y);
    viewer.viewport.zoomTo(viewer.viewport.getHomeZoom() * Math.max(1.8, focus.minZoom / 100), undefined, true);
    viewer.viewport.panTo(center, true);
    viewer.viewport.applyConstraints(true);
    paint.current();
  }, [focus, status]);

  function zoom(factor: number) {
    const viewport = viewerRef.current?.viewport;
    viewport?.zoomBy(factor);
    viewport?.applyConstraints();
  }

  function startDrag(event: PointerEvent<HTMLButtonElement>) {
    if (event.button !== 0) return;
    const rect = event.currentTarget.getBoundingClientRect();
    dragging.current = { pointer: event.pointerId, offsetX: event.clientX - (rect.left + rect.width / 2),
      offsetY: event.clientY - (rect.top + rect.height / 2) };
    event.currentTarget.setPointerCapture(event.pointerId);
  }

  function moveDrag(event: PointerEvent<HTMLButtonElement>) {
    const drag = dragging.current;
    const rect = element.current?.getBoundingClientRect();
    if (!drag || !rect || drag.pointer !== event.pointerId) return;
    const pixel = new OpenSeadragon.Point(event.clientX - rect.left - drag.offsetX, event.clientY - rect.top - drag.offsetY);
    const position = imagePosition(pixel, true);
    if (position) onDrag(position);
  }

  const rendered = draft ? [...marks.filter(mark => mark.id !== draft.id), draft] : marks;

  return <div className={`atlas-viewport${placing ? ' is-placing' : ''}`}>
    <div className="atlas-tiles" ref={element} role="region" aria-label="Интерактивная карта" />
    {status === 'ready' && <>
      <div className="atlas-mist" aria-hidden="true" />
      <div className="atlas-labels">
        {rendered.map(mark => {
          const editing = mark.id === draft?.id;
          const glyph = mark.icon === 'auto' ? markTypes[mark.type].icon : markIcons[mark.icon].glyph;
          return <button key={mark.id} type="button"
            ref={node => { if (node) nodes.current.set(mark.id, node); else nodes.current.delete(mark.id); }}
            className={`atlas-label atlas-label--${mark.type}${mark.visible ? '' : ' is-private'}${mark.id === selected?.id || editing ? ' is-selected' : ''}`}
            aria-label={mark.title || 'Новая метка'} data-editing={editing}
            onClick={() => { if (!editing && !placing) onSelect(mark); }}
            onPointerDown={editing ? startDrag : undefined} onPointerMove={editing ? moveDrag : undefined}
            onLostPointerCapture={editing ? () => { dragging.current = null; } : undefined}>
            {(glyph || editing) && <span aria-hidden="true">{glyph || '＋'}</span>}
            {mark.title || 'Новая метка'}
          </button>;
        })}
      </div>
      <div className="atlas-zoom" aria-label="Масштаб карты">
        <button type="button" onClick={() => zoom(1 / 1.3)} aria-label="Уменьшить карту">−</button>
        <button type="button" className="atlas-scale" onClick={() => viewerRef.current?.viewport.goHome()} aria-label={`Масштаб ${scale}%. Сбросить`}>{scale}%</button>
        <button type="button" onClick={() => zoom(1.3)} aria-label="Увеличить карту">+</button>
      </div>
    </>}
    {status === 'loading' && <p className="atlas-map-status" role="status">Загрузка карты…</p>}
    {status === 'failed' && <div className="atlas-map-status" role="status">
      Не удалось загрузить карту <button type="button" onClick={() => { setStatus('loading'); setRetry(value => value + 1); }}>Повторить</button>
    </div>}
  </div>;
}
