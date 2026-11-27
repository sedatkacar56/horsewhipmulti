import { ctx } from "./canvas.js";

const TRACK_ART = "../../assets/reference-race/track/";
const LAYER_HEIGHTS = [90, 70, 90, 280, 47, 31, 120];
const trackLayers = LAYER_HEIGHTS.map((_, index) => loadImage(`${TRACK_ART}${index + 1}.jpg`));
const furlongMarker = loadImage(`${TRACK_ART}mr.png`);
const pageBackground = loadImage("../../assets/reference-race/bg.jpg");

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

export function drawTrack(params, horses) {
  const {
    VIEW_W, VIEW_H, worldWidth, laneGap, laneOffset, finishLine,
    FURLONGS_TOTAL, START_X
  } = params;

  ctx.fillStyle = "#4c8738";
  ctx.fillRect(0, 0, worldWidth, VIEW_H);

  const grass = trackLayers[3];
  if (grass.complete && grass.naturalWidth) {
    drawTiled(grass, 0, VIEW_H, worldWidth);
  } else if (pageBackground.complete && pageBackground.naturalWidth) {
    drawTiled(pageBackground, 0, VIEW_H, worldWidth);
  }

  const sourceHeight = LAYER_HEIGHTS.reduce((sum, height) => sum + height, 0);
  const scaleY = Math.min(1, VIEW_H / sourceHeight);
  let y = 0;
  trackLayers.forEach((image, index) => {
    const height = LAYER_HEIGHTS[index] * scaleY;
    if (index !== 3) drawTiled(image, y, height, worldWidth);
    y += height;
  });

  const topRail = laneOffset - laneGap / 2 - 8;
  const bottomRail = laneOffset - laneGap / 2 + horses.length * laneGap;
  ctx.save();
  ctx.strokeStyle = "rgba(255,255,255,.52)";
  ctx.lineWidth = 2;
  ctx.setLineDash([10, 7]);
  for (let index = 1; index < horses.length; index++) {
    const laneY = laneOffset - laneGap / 2 + index * laneGap;
    ctx.beginPath();
    ctx.moveTo(0, laneY);
    ctx.lineTo(worldWidth, laneY);
    ctx.stroke();
  }
  ctx.setLineDash([]);
  ctx.restore();

  drawRail(topRail, worldWidth);
  drawRail(bottomRail, worldWidth);
  drawStartGate(START_X, topRail, bottomRail);
  drawFurlongMarkers(START_X, finishLine, FURLONGS_TOTAL, topRail, bottomRail);
  drawFinishLine(finishLine, VIEW_H);

  if (VIEW_W > 0) {
    ctx.fillStyle = "rgba(28,48,24,.58)";
    ctx.fillRect(30, topRail, 4, Math.max(0, bottomRail - topRail));
  }
}

function drawRail(y, width) {
  ctx.fillStyle = "#ded9c8";
  ctx.fillRect(0, y, width, 5);
  ctx.fillStyle = "#727b78";
  for (let x = 0; x < width; x += 38) ctx.fillRect(x, y - 3, 4, 11);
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
    ctx.strokeStyle = "rgba(255,255,255,.72)";
    ctx.lineWidth = 2;
    ctx.setLineDash([8, 6]);
    ctx.beginPath();
    ctx.moveTo(x, top);
    ctx.lineTo(x, bottom);
    ctx.stroke();
    ctx.restore();

    if (furlongMarker.complete && furlongMarker.naturalWidth) {
      ctx.drawImage(furlongMarker, x - 20, Math.max(4, top - 52), 40, 40);
    } else {
      ctx.fillStyle = "#eee4c6";
      ctx.fillRect(x - 16, Math.max(4, top - 30), 32, 20);
    }
    ctx.fillStyle = "#fff";
    ctx.strokeStyle = "#111";
    ctx.lineWidth = 3;
    ctx.font = "bold 12px Arial";
    ctx.textAlign = "center";
    ctx.strokeText(`${total - furlong + 1}f`, x, Math.max(18, top - 25));
    ctx.fillText(`${total - furlong + 1}f`, x, Math.max(18, top - 25));
  }
}

function drawFinishLine(x, height) {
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
  ctx.fillRect(x - 34, 8, 68, 24);
  ctx.fillStyle = "#fff";
  ctx.font = "bold 14px Arial";
  ctx.textAlign = "center";
  ctx.fillText("FINISH", x, 25);
}
