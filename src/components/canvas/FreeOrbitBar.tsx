import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { createCameraMoveBlock } from '@/model/factories';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';

export interface FreeOrbitBarProps {
  compId: string;
  shotId: string | null;
}

const ANGLE_PRESETS: ReadonlyArray<{ label: string; yawDeg: number; pitchDeg: number }> = [
  { label: 'Three-quarter right', yawDeg: 28, pitchDeg: -14 },
  { label: 'Three-quarter left', yawDeg: -28, pitchDeg: -14 },
  { label: 'Profile right', yawDeg: 72, pitchDeg: 0 },
  { label: 'Profile left', yawDeg: -72, pitchDeg: 0 },
  { label: 'Top down', yawDeg: 0, pitchDeg: -72 },
  { label: 'Low angle', yawDeg: 0, pitchDeg: 28 },
  { label: 'Front', yawDeg: 0, pitchDeg: 0 },
];

/**
 * 1-to-1 Raylight Free Orbit HUD & 3D Camera Frustum Wireframe:
 * - Renders when Orbit tool (`⇧F`) is active (without a Camera move selected) OR when `freeOrbit.active` is true
 * - Displays the floating 4-button HUD bar (`Angle` 7 presets, `Pin`, `Back to camera`, `Crop`)
 * - Draws the `--color-camera-zoom` 3D camera frustum wireframe showing the shot camera in 3D space.
 */
export function FreeOrbitBar({ compId, shotId }: FreeOrbitBarProps) {
  const activeTool = useEditorUIStore((s) => s.activeTool);
  const selectedCameraMoveId = useEditorUIStore((s) => s.selectedCameraMoveId);
  const freeOrbit = useEditorUIStore((s) => s.freeOrbit);
  const setFreeOrbit = useEditorUIStore((s) => s.setFreeOrbit);
  const resetFreeOrbit = useEditorUIStore((s) => s.resetFreeOrbit);
  const setActiveTool = useEditorUIStore((s) => s.setActiveTool);
  const selectCameraMove = useEditorUIStore((s) => s.selectCameraMove);
  const mutate = useDocumentStore((s) => s.mutate);

  const visible = !selectedCameraMoveId && (activeTool === 'orbit' || freeOrbit.active);
  if (!visible) return null;

  const handlePinToCameraMove = () => {
    if (!shotId) return;
    const t = usePlaybackStore.getState().currentTime;
    const move = createCameraMoveBlock(Math.max(0, t), 1);
    move.end.orbitX = Math.round(freeOrbit.yawDeg);
    move.end.orbitY = Math.round(freeOrbit.pitchDeg);
    mutate('Pin orbit as camera move', (draft) => {
      const shot = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shotId);
      if (!shot) return;
      if (!shot.camera.moves) shot.camera.moves = [];
      shot.camera.moves.push(move);
    });
    resetFreeOrbit();
    selectCameraMove(move.id);
    toast.success('Pinned camera angle as Camera move');
  };

  // Project a 3D camera frustum wireframe relative to the current free-orbit angle
  const yawRad = (freeOrbit.yawDeg * Math.PI) / 180;
  const pitchRad = (freeOrbit.pitchDeg * Math.PI) / 180;
  const apexX = 500 - Math.sin(yawRad) * 210;
  const apexY = 281 - Math.sin(pitchRad) * 160;
  const cosY = Math.cos(yawRad);
  const cosP = Math.cos(pitchRad);
  const hw = 180 * Math.max(0.25, Math.abs(cosY));
  const hh = 101 * Math.max(0.25, Math.abs(cosP));
  const cx = 500;
  const cy = 281;
  const corners: Array<[number, number]> = [
    [cx - hw, cy - hh],
    [cx + hw, cy - hh],
    [cx + hw, cy + hh],
    [cx - hw, cy + hh],
  ];

  return (
    <>
      {/* 3D Camera Frustum Wireframe SVG when orbited */}
      {freeOrbit.active ? (
        <svg
          aria-label="Orbit camera frustum"
          viewBox="0 0 1000 562"
          preserveAspectRatio="xMidYMid meet"
          className="pointer-events-none absolute inset-0 z-15 h-full w-full select-none"
        >
          <g stroke="var(--color-camera-zoom)" strokeWidth="1" strokeOpacity="0.55" fill="none">
            {corners.map(([x, y], idx) => (
              <line key={idx} x1={apexX} y1={apexY} x2={x} y2={y} />
            ))}
            <polygon points={corners.map(([x, y]) => `${x},${y}`).join(' ')} fill="var(--color-camera-zoom)" fillOpacity="0.04" />
            <circle cx={apexX} cy={apexY} r="4" fill="var(--color-camera-zoom)" />
          </g>
        </svg>
      ) : null}

      {/* Floating 4-Button Orbit HUD Bar */}
      <div
        data-ui="canvas.free-orbit-bar"
        className="absolute bottom-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 rounded-lg border border-border bg-popover/95 p-1 text-xs shadow-xl backdrop-blur-md"
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button data-ui="toolbar.orbit.angle" size="xs" variant="ghost" className="h-6 px-2 text-[11px]">
              {freeOrbit.preset ?? 'Angle'} ▾
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="start" className="w-44">
            {ANGLE_PRESETS.map((p) => (
              <DropdownMenuItem
                key={p.label}
                onSelect={() =>
                  setFreeOrbit({
                    yawDeg: p.yawDeg,
                    pitchDeg: p.pitchDeg,
                    active: p.yawDeg !== 0 || p.pitchDeg !== 0,
                    preset: p.label,
                  })
                }
              >
                {p.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          data-ui="toolbar.orbit.pin"
          size="xs"
          variant="ghost"
          title="Pin the view in the world so camera moves stop carrying it"
          onClick={handlePinToCameraMove}
          className="h-6 px-2 text-[11px]"
        >
          Pin
        </Button>

        <Button
          data-ui="toolbar.orbit.back-to-camera"
          size="xs"
          variant="secondary"
          title="Back to the shot's camera (⇧F)"
          onClick={() => {
            resetFreeOrbit();
            setActiveTool('select');
          }}
          className="h-6 px-2 text-[11px]"
        >
          Back to camera
        </Button>

        <Button
          data-ui="toolbar.crop.start"
          size="xs"
          variant="ghost"
          title="Crop media"
          onClick={() => toast.info('Crop active layer')}
          className="h-6 px-2 text-[11px]"
        >
          Crop
        </Button>
      </div>
    </>
  );
}
