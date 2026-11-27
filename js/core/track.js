import { ctx } from "./canvas.js";
import { getRaceSurfaceBounds } from "./race-surface.js";

const TRACK_ART = "assets/reference-race/track/";
const TOP_LAYERS = [90, 70, 90];
const BOTTOM_LAYERS = [47, 31, 120];
const trackLayers = Array.from({ length: 7 }, (_, index) => loadImage(`${TRACK_ART}${index + 1}.jpg`));
const furlongMarker = loadImage(`${TRACK_ART}mr.png`);
const pageBackground = loadImage("assets/reference-race/bg.jpg");

function loadImage(src) {
  const image = new Image();
  image.src = src;
  return image;
}

function drawTiled(image, y, height, width) {
  if (!image.complete || !image.naturalWidth || height <= 0) return;
  for (let x = 0; x < width; x += image.naturalWidth) {
    ctx.drawImage(image, x, y, image.naturalWidth, height);
  }
}

function drawBands(indices, sourceHeights, y, height, width) {
  const total = sourceHeights.reduce((sum, value) => sum + value, 0);
  let offset = y;
  indices.forEach((index, position) => {
    const layerHeight = height * sourceHeights[position] / total;
    drawTiled(trackLayers[index], offset, layerHeight, width);
    offset += layerHeight;
  });
}

export function drawTrack(params, horses) {
  const {
    VIEW_W, VIEW_H, worldWidth, laneGap, laneOffset, finishLine,
    FURLONGS_TOTAL, START_X
  } = params;
  const surface = getRaceSurfaceBounds(VIEW_H);
  const topBand = surface.top - 10;
  const bottomBand = VIEW_H - surface.bottom - 10;

  ctx.fillStyle = "#477d34";
  ctx.fillRect(0, 0, worldWidth, VIEW_H);
  const grass = trackLayers[3];
  if (grass.complete && grass.naturalWidth) drawTiled(grass, 0, VIEW_H, worldWidth);
  else if (pageBackground.complete && pageBackground.naturalWidth) drawTiled(pageBackground, 0, VIEW_H, worldWidth);

  drawBands([0, 1, 2], TOP_LAYERS, 0, topBand, worldWidth);
  drawBands([4, 5, 6], BOTTOM_LAYERS, VIEW_H - bottomBand, bottomBand, worldWidth);

  const trackTop = Math.max(surface.top, laneOffset - laneGap / 2);
  const trackBottom = Math.min(surface.bottom, trackTop + horses.length * laneGap);
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,.18)";
  ctx.lineWidth = 1;
  ctx.setLineDash([7, 11]);
  for (let index = 1; index < horses.length; index++) {
    const laneY = laneOffset + (index - 0.5) * laneGap;
    ctx.beginPath();
    ctx.moveTo(0, laneY);
    ctx.lineTo(worldWidth, laneY);
    ctx.stroke();
  }
  ctx.restore();

  drawRail(trackTop, worldWidth);
  drawRail(trackBottom, worldWidth);
  drawStartGate(START_X, trackTop, trackBottom);
  drawFurlongMarkers(START_X, finishLine, FURLONGS_TOTAL, trackTop, trackBottom);
  drawFinishLine(finishLine, VIEW_H, FURLONGS_TOTAL);

  if (VIEW_W > 0) {
    ctx.fillStyle = "rgba(28,48,24,.62)";
    ctx.fillRect(30, trackTop, 4, Math.max(0, trackBottom - trackTop));
  }
}

function drawRail(y, width) {
  ctx.fillStyle = "#eee9d7";
  ctx.fillRect(0, y, width, 4);
  ctx.fillStyle = "#717872";
  for (let x = 0; x < width; x += 36) ctx.fillRect(x, y - 3, 4, 10);
}

function drawStartGate(x, top, bottom) {
  ctx.fillStyle = "#2e302c";
  ctx.fillRect(x - 5, top, 5, bottom - top);
  ctx.fillRect(x + 16, top, 5, bottom - top);
  for (let index = 0; index < 6; index++) {
    ctx.fillStyle = index % 2 ? "#d8d2bc" : "#3f443e";
    ctx.fillRect(x + index * 2, top, 2, bottom - top);
  }
}

function drawFurlongMarkers(start, finish, total, top, bottom) {
  if (!total || !Number.isFinite(finish - start)) return;
  for (let furlong = 1; furlong <= total; furlong++) {
    const x = start + (finish - start) * (furlong / total);
    ctx.save();
    ctx.strokeStyle = "rgba(255,255,255,.62)";
    ctx.lineWidth = 1;
    ctx.setLineDash([7, 9]);
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
    ctx.restore();

    if (furlongMarker.complete && furlongMarker.naturalWidth) {
      ctx.drawImage(furlongMarker, x - 18, Math.max(4, top - 42), 36, 36);
    }
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 3;
    ctx.font = "bold 11px Arial";
    ctx.textAlign = "center";
    ctx.strokeText(`${furlong}f`, x, Math.max(18, top - 18));
    ctx.fillText(`${furlong}f`, x, Math.max(18, top - 18));
  }
}

function drawFinishLine(x, height, totalFurlongs) {
  ctx.fillStyle = "#fff";
  ctx.fillRect(x - 4, 0, 8, height);
  const square = 16;
  for (let y = 0; y < height; y += square) {
    for (let column = 0; column < 2; column++) {
      ctx.fillStyle = ((y / square + column) % 2) ? "#111" : "#fff";
      ctx.fillRect(x + 4 + column * square, y, square, square);
    }
  }
  ctx.fillStyle = "rgba(0,0,0,.72)";
  const finishLabel = `FINISH · ${totalFurlongs}f`;
  ctx.fillRect(x - 52, 8, 104, 24);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 14px Arial";
  ctx.textAlign = "center";
  ctx.fillText(finishLabel, x, 25);
}
