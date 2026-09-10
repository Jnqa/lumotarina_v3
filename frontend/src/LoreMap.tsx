import { useRef, useState, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import OpenSeadragon from 'openseadragon';
import './LoreMap.css';

const TILE_BASE_URL = import.meta.env.VITE_MAP_TILES_BASE_URL || 'https://7871309f-1cc3-4e52-b3e7-0092c8fa743f.selstorage.ru/maps/map-tiles';
const maps = [
  { id: 'lumotarina', label: 'Люмотарина', tileSource: `${TILE_BASE_URL}/Lumotarina/Lumotarina.dzi` },
  { id: 'noktarina', label: 'Ноктарина', tileSource: `${TILE_BASE_URL}/Noktarina/Noktarina.dzi` },
] as const;

export default function LoreMap() {
  const nav = useNavigate();
  const viewerElementRef = useRef<HTMLDivElement | null>(null);
  const viewerRef = useRef<OpenSeadragon.Viewer | null>(null);
  const [activeMap, setActiveMap] = useState<(typeof maps)[number]['id']>(maps[0].id);
  const [scale, setScale] = useState(200);

  useEffect(() => {
    if (!viewerElementRef.current) return;
    const viewer = OpenSeadragon({
      element: viewerElementRef.current,
      prefixUrl: 'https://openseadragon.github.io/openseadragon/images/',
      tileSources: maps[0].tileSource,
      drawer: 'canvas',
      showNavigationControl: false,
      maxZoomPixelRatio: 5,
      visibilityRatio: 0.75,
      constrainDuringPan: true,
      gestureSettingsMouse: { clickToZoom: false, dblClickToZoom: false, flickEnabled: true, pinchToZoom: true, scrollToZoom: true },
      gestureSettingsTouch: { clickToZoom: false, dblClickToZoom: false, flickEnabled: true, pinchToZoom: true, scrollToZoom: false },
    });
    viewerRef.current = viewer;
    viewer.addHandler('open', () => {
      viewer.viewport.zoomTo(viewer.viewport.getHomeZoom() * 2, undefined, true);
    });
    viewer.addHandler('zoom', () => {
      const homeZoom = viewer.viewport.getHomeZoom();
      setScale(Math.round((viewer.viewport.getZoom() / homeZoom) * 100));
    });
    return () => { viewer.destroy(); viewerRef.current = null; };
  }, []);

  useEffect(() => {
    const tileSource = maps.find((map) => map.id === activeMap)?.tileSource ?? maps[0].tileSource;
    viewerRef.current?.open(tileSource as unknown as OpenSeadragon.TileSourceSpecifier);
  }, [activeMap]);

  function changeZoom(direction: 1 | -1) {
    viewerRef.current?.viewport.zoomBy(direction > 0 ? 1.18 : 0.84);
  }

  function resetView() {
    const viewer = viewerRef.current;
    if (!viewer) return;
    viewer.viewport.goHome(true);
    viewer.viewport.zoomTo(viewer.viewport.getHomeZoom() * 2, undefined, true);
  }

  return (
    <div className="lore-map-root">
      <header className="lore-map-header">
        <button className="lore-map-back" onClick={() => nav('/')} aria-label="Вернуться на главную">
          <span aria-hidden="true">←</span><span>Главная</span>
        </button>
        <div className="lore-map-heading"><span className="lore-map-kicker">Атлас мира</span><h1>Карта</h1></div>
        <div className="lore-map-zoom" aria-label="Масштаб карты">
          <button onClick={() => changeZoom(-1)} aria-label="Уменьшить карту">−</button>
          <button onClick={resetView} className="lore-map-zoom-value" aria-label="Сбросить масштаб">{scale}%</button>
          <button onClick={() => changeZoom(1)} aria-label="Увеличить карту">+</button>
        </div>
      </header>
      <div className="lore-map-toolbar">
        <div className="lore-map-switcher" role="tablist" aria-label="Выбор карты">
          {maps.map((map) => (
            <button key={map.id} className={activeMap === map.id ? 'active' : ''} onClick={() => setActiveMap(map.id)} role="tab" aria-selected={activeMap === map.id}>
              {map.label}
            </button>
          ))}
        </div>
        <span className="lore-map-hint">Перемещайте карту жестом · pinch для масштаба</span>
      </div>
      <div className="lore-map-wrap">
        <div className="lore-map-viewer" ref={viewerElementRef} aria-label="Интерактивная карта" />
      </div>
    </div>
  );
}
