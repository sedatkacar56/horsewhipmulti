export function getRaceSurfaceBounds(viewHeight) {
  const topScenery = Math.round(Math.min(150, Math.max(72, viewHeight * 0.18)));
  const bottomScenery = Math.round(Math.min(110, Math.max(60, viewHeight * 0.13)));
  return {
    top: topScenery + 10,
    bottom: viewHeight - bottomScenery - 10
  };
}
