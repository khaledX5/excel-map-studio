import { WebMercatorViewport } from '@deck.gl/core';
import { ColumnLayer, ScatterplotLayer, TextLayer } from '@deck.gl/layers';
import { MapboxOverlay } from '@deck.gl/mapbox';
import maplibregl from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import { pickLabels } from './labels.js';
import { bubbleRadius, metersPerPixel } from './look.js';

const BASEMAP = 'https://tiles.openfreemap.org/styles/positron';
const BAR_HEIGHT = 2.2;
const BAR_WIDTH = 0.17;
const MIN_BAR = 0.015;
const TURN_STEP = 15;
const MAX_PITCH = 75;
const START = { center: [-98, 39], zoom: 3.4, pitch: 45, bearing: 0 };

const MATERIAL = { ambient: 0.55, diffuse: 0.6, shininess: 40, specularColor: [40, 40, 40] };
const PLACE_NAME_OPACITY = 0.45;
const LABEL_SIZE = 13;
const LABEL_HEIGHT = 18;
const LABEL_PADDING = 4;
const LABEL_FONT = '"Segoe UI", system-ui, sans-serif';
const ruler = document.createElement('canvas').getContext('2d');

function textWidth(text, bold) {
  ruler.font = `${bold ? 700 : 400} ${LABEL_SIZE}px ${LABEL_FONT}`;
  return ruler.measureText(text).width;
}

/** How far a spot is from the camera, as the 3D projection measures it. */
function depthOf(viewport, position) {
  const m = viewport.viewProjectionMatrix;
  const [x, y, z] = viewport.projectPosition(position);
  return m[3] * x + m[7] * y + m[11] * z + m[15];
}

/** items: [{ id, lng, lat, part, rgb, text, bold, tip }] */
export function createScene(container, { onSelect, onViewChange, onError }) {
  const map = new maplibregl.Map({
    container, style: BASEMAP, ...START, maxPitch: MAX_PITCH, attributionControl: { compact: false },
    canvasContextAttributes: { antialias: true, preserveDrawingBuffer: true },
  });
  map.addControl(new maplibregl.NavigationControl({ visualizePitch: true }), 'top-right');
  let shown = { items: [], mode: 'bars', size: 60, labels: true, characters: [] };

  const overlay = new MapboxOverlay({
    interleaved: true,
    layers: [],
    getTooltip: ({ object }) => object && { text: object.tip },
    onClick: ({ object }) => object && onSelect(object.id),
  });
  map.once('load', () => {
    map.getStyle().layers.filter((layer) => layer.type === 'symbol').forEach((layer) => {
      map.setPaintProperty(layer.id, 'text-opacity', PLACE_NAME_OPACITY);
      map.setPaintProperty(layer.id, 'icon-opacity', PLACE_NAME_OPACITY);
    });
    map.addControl(overlay);
  });
  map.on('error', ({ error }) => onError(error));

  /** The labels that fit on the screen now, without covering each other. Scale undoes the perspective, so all text is the same size. */
  function visibleLabels(top) {
    const { clientWidth: width, clientHeight: height } = map.getCanvas();
    const [longitude, latitude] = map.getCenter().toArray();
    const viewport = new WebMercatorViewport({ width, height, longitude, latitude, zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() });
    const centerDepth = depthOf(viewport, [longitude, latitude, 0]);
    const boxes = shown.items.map((item) => {
      const position = [item.lng, item.lat, top(item)];
      const [x, y] = viewport.project(position);
      const label = { text: item.text, bold: item.bold, position, scale: depthOf(viewport, position) / centerDepth };
      return { label, x, y, width: item.textWidth + LABEL_PADDING * 2, height: LABEL_HEIGHT, rank: item.part };
    });
    return pickLabels(boxes.filter(({ x, y }) => x > 0 && x < width && y > 0 && y < height)).map(({ label }) => label);
  }

  function draw() {
    const { items, mode, size, labels, characters } = shown;
    const bars = mode === 'bars';
    const heightScale = size * BAR_HEIGHT * metersPerPixel(map.getCenter().lat, map.getZoom());
    const top = (d) => (bars ? Math.max(MIN_BAR, d.part) * heightScale : 0);
    const shape = bars
      ? new ColumnLayer({
        id: 'bars', data: items, pickable: true, extruded: true, diskResolution: 4, angle: 45,
        radius: Math.max(5, size * BAR_WIDTH), radiusUnits: 'pixels', elevationScale: heightScale, material: MATERIAL,
        getPosition: (d) => [d.lng, d.lat], getElevation: (d) => Math.max(MIN_BAR, d.part), getFillColor: (d) => d.rgb,
      })
      : new ScatterplotLayer({
        id: 'bubbles', data: items, pickable: true, billboard: true, radiusUnits: 'pixels', lineWidthUnits: 'pixels',
        stroked: true, getLineWidth: 1.5, getLineColor: [255, 255, 255], parameters: { depthCompare: 'always' },
        getPosition: (d) => [d.lng, d.lat], getRadius: (d) => bubbleRadius(d.part, size * 0.6), getFillColor: (d) => [...d.rgb, 205],
        updateTriggers: { getRadius: size },
      });
    const named = labels ? visibleLabels(top) : [];
    const text = (bold) => new TextLayer({
      id: bold ? 'labels-bold' : 'labels', data: named.filter((d) => d.bold === bold), characterSet: characters,
      getPosition: (d) => d.position, getText: (d) => d.text, getSize: (d) => LABEL_SIZE * d.scale, getColor: [24, 34, 44],
      getPixelOffset: (d) => [0, bars ? -13 * d.scale : 0], fontFamily: LABEL_FONT, fontWeight: bold ? 700 : 400,
      fontSettings: { sdf: true, fontSize: 48, buffer: 8 }, parameters: { depthCompare: 'always' },
      background: true, getBackgroundColor: [255, 255, 255, 215], backgroundPadding: [LABEL_PADDING, 1],
    });
    overlay.setProps({ layers: [shape, text(false), text(true)] });
  }

  const currentView = () => ({ center: map.getCenter().toArray(), zoom: map.getZoom(), pitch: map.getPitch(), bearing: map.getBearing() });
  map.on('move', draw);
  map.on('moveend', ({ byCode }) => !byCode && onViewChange(currentView()));

  function fit(points, animate = true) {
    if (points.length === 0) return;
    const bounds = points.reduce((box, p) => box.extend([p.lng, p.lat]), new maplibregl.LngLatBounds());
    map.fitBounds(bounds, { padding: { top: 70, right: 75, bottom: 10, left: 75 }, maxZoom: 12, pitch: map.getPitch(), bearing: map.getBearing(), animate });
  }

  const turns = {
    up: () => ({ pitch: Math.min(MAX_PITCH, map.getPitch() + TURN_STEP) }),
    down: () => ({ pitch: Math.max(0, map.getPitch() - TURN_STEP) }),
    left: () => ({ bearing: map.getBearing() - TURN_STEP }),
    right: () => ({ bearing: map.getBearing() + TURN_STEP }),
  };

  return {
    fit,
    show(next) {
      const items = next.items.map((item) => ({ ...item, textWidth: textWidth(item.text, item.bold) }));
      shown = { ...next, items, characters: [...new Set(items.flatMap((item) => [...item.text]))] };
      draw();
    },
    setView: (view) => map.jumpTo(view, { byCode: true }),
    turn: (direction) => map.easeTo({ ...turns[direction](), duration: 250 }),
    /** Waits for the next full frame, so the picture is never blank or half drawn. */
    async picture() {
      if (!map.areTilesLoaded()) await map.once('idle');
      const frame = map.once('render');
      map.triggerRepaint();
      await frame;
      return map.getCanvas();
    },
  };
}
