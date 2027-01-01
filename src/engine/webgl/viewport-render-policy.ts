/** Paused viewports draw on invalidation except for live procedural backgrounds. */
export function shouldRenderContinuously(isPlaying: boolean, liveShader: boolean, hoverTime: number | null): boolean {
  return isPlaying || (liveShader && hoverTime === null);
}

/** Procedural background time must never replace the timeline time used for the scene. */
export function viewportRenderTimes(
  previewTime: number, isPlaying: boolean, liveShader: boolean, hoverTime: number | null, clockMs: number,
) {
  return {
    sceneTime: previewTime,
    backgroundTime: liveShader && !isPlaying && hoverTime === null ? clockMs / 1000 : previewTime,
  };
}
