import { download, fileName } from './dom.js';

const CREDIT = '© OpenStreetMap contributors, OpenMapTiles, OpenFreeMap';
const FONT = '"Segoe UI", system-ui, sans-serif';
const INK = '#18222c';
const MAX_LEGEND_ROWS = 14;
const QUALITY = 0.93;

function box(ctx, x, y, width, height) {
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.fillRect(x, y, width, height);
  ctx.fillStyle = INK;
}

function drawLegend(ctx, legend) {
  const rows = legend.slice(0, MAX_LEGEND_ROWS);
  if (rows.length === 0) return;
  ctx.font = `13px ${FONT}`;
  const width = Math.max(...rows.map((row) => ctx.measureText(row.name).width)) + 50;
  box(ctx, 14, 60, width, rows.length * 21 + 14);
  rows.forEach((row, i) => {
    ctx.fillStyle = row.color;
    ctx.fillRect(26, 72 + i * 21, 12, 12);
    ctx.fillStyle = INK;
    ctx.fillText(row.name, 46, 78.5 + i * 21);
  });
}

/** Copies the map and adds its name, the colour legend and the map credit. */
function compose(mapCanvas, { title, legend }) {
  const canvas = Object.assign(document.createElement('canvas'), { width: mapCanvas.width, height: mapCanvas.height });
  const { clientWidth, clientHeight } = mapCanvas;
  const ctx = canvas.getContext('2d');
  ctx.drawImage(mapCanvas, 0, 0);
  ctx.scale(mapCanvas.width / clientWidth, mapCanvas.width / clientWidth);
  ctx.textBaseline = 'middle';
  ctx.font = `700 18px ${FONT}`;
  box(ctx, 14, 14, ctx.measureText(title).width + 28, 38);
  ctx.fillText(title, 28, 34);
  drawLegend(ctx, legend);
  ctx.font = `11px ${FONT}`;
  const width = ctx.measureText(CREDIT).width + 14;
  box(ctx, clientWidth - width, clientHeight - 20, width, 20);
  ctx.fillText(CREDIT, clientWidth - width + 7, clientHeight - 10);
  return canvas;
}

const toBlob = (canvas, type) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('The picture could not be created.'))), type, QUALITY);
});

async function toPdf(canvas) {
  const { jsPDF } = await import('jspdf');
  const size = [canvas.width, canvas.height];
  const pdf = new jsPDF({ orientation: canvas.width > canvas.height ? 'landscape' : 'portrait', unit: 'px', format: size, hotfixes: ['px_scaling'] });
  pdf.addImage(canvas.toDataURL('image/jpeg', QUALITY), 'JPEG', 0, 0, ...size);
  return pdf.output('blob');
}

export async function exportMap(mapCanvas, format, details) {
  const canvas = compose(mapCanvas, details);
  const blob = format === 'pdf' ? await toPdf(canvas) : await toBlob(canvas, `image/${format}`);
  download(blob, `${fileName(details.title)}.${format === 'jpeg' ? 'jpg' : format}`);
}
