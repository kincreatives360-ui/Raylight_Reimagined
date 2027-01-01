import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { resolveCameraFrame } from '@/engine/webgl/camera-frame';
import type { CompNode } from '@/model/project-document';
import { useEditorUIStore } from '@/stores/editor-ui-store';
import { usePlaybackStore } from '@/stores/playback-store';
import { ORBIT_PRESETS } from '@/engine/webgl/orbit-gestures';

export interface FreeOrbitBarProps {
  comp: CompNode;
}

/** Floating controls for free inspection. The viewport renders the camera frustum. */
export function FreeOrbitBar({ comp }: FreeOrbitBarProps) {
  const cameraViewMode = useEditorUIStore((s) => s.cameraViewMode);
  const setFreeOrbit = useEditorUIStore((s) => s.setFreeOrbit);
  const returnToAuthoredCamera = useEditorUIStore((s) => s.returnToAuthoredCamera);
  const pinned = useEditorUIStore((s) => s.pinnedCamera !== null);
  const toggleOrbitPin = useEditorUIStore((s) => s.toggleOrbitPin);

  const visible = cameraViewMode === 'free-inspection';
  if (!visible) return null;

  const handlePin = () => toggleOrbitPin(resolveCameraFrame(comp, usePlaybackStore.getState().getPreviewTime()).camera);

  return (
      <div
        data-ui="canvas.free-orbit-bar"
        role="toolbar"
        aria-label="Orbit view"
        className="absolute bottom-16 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1 whitespace-nowrap rounded-lg border border-border/60 bg-popover/95 p-1 text-xs shadow-lg backdrop-blur-md"
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button data-ui="toolbar.orbit.angle" size="xs" variant="ghost" className="h-7 gap-1.5 px-2 text-xs">
              <Icon name="orbit" size={14} />
              Angle
              <Icon name="chevron-down" size={10} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent side="top" align="center" sideOffset={6} className="w-[132px] min-w-[132px] rounded-lg p-1">
            {ORBIT_PRESETS.map((p) => (
              <DropdownMenuItem
                key={p.label}
                className="justify-start"
                onSelect={() => {
                  const camera = resolveCameraFrame(comp, usePlaybackStore.getState().getPreviewTime()).camera;
                  setFreeOrbit({
                    yawDeg: p.yawDeg,
                    pitchDeg: p.pitchDeg,
                    preset: p.label,
                    absoluteAngles: true,
                    relativeToYawDeg: camera.yawDeg,
                    relativeToPitchDeg: camera.pitchDeg,
                  });
                }}
              >
                {p.label}
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>

        <Button
          data-ui="toolbar.orbit.pin"
          size="xs"
          variant={pinned ? 'secondary' : 'ghost'}
          title="Pin the view in the world so camera moves stop carrying it"
          aria-pressed={pinned}
          onClick={handlePin}
          className="h-7 gap-1.5 px-2 text-xs"
        >
          <Icon name="pin" size={14} />
          {pinned ? 'Pinned' : 'Pin'}
        </Button>

        <Button
          data-ui="toolbar.orbit.back-to-camera"
          size="xs"
          variant="ghost"
          title="Back to the shot's camera (⇧F)"
          onClick={() => {
            returnToAuthoredCamera();
          }}
          className="h-7 gap-1.5 px-2 text-xs"
        >
          <Icon name="camera" size={14} />
          Back to camera
        </Button>

      </div>
  );
}
