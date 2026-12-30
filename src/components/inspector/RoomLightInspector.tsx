import { Button } from '@/components/ui/Button';
import { ColorRow } from '@/components/ui/ColorRow';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/DropdownMenu';
import { Icon } from '@/components/ui/Icon';
import { NumberField } from '@/components/ui/NumberField';
import { ALL_ROOM_ENVIRONMENTS } from '@/engine/lighting/RoomEnvironment';
import { createDefaultLight } from '@/model/factories';
import type { LightActor, LightType, RoomEnvironmentId, ShotNode } from '@/model/project-document';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export interface RoomLightInspectorProps {
  compId: string;
  shot: ShotNode;
  mode: 'room' | 'light';
  light?: LightActor;
}

const LIGHT_ADD_OPTIONS: ReadonlyArray<{ type: LightType; icon: 'light-spot' | 'light-point' | 'light-area' | 'sun' }> = [
  { type: 'Spot', icon: 'light-spot' },
  { type: 'Point', icon: 'light-point' },
  { type: 'Area', icon: 'light-area' },
  { type: 'Sun', icon: 'sun' },
];

/**
 * 1-to-1 Raylight `Room`, `Light`, and `Spot` Inspector matching the live reference:
 * - `Room`: `Ambience %` (with lamp icon) + 6 `Environment` options
 * - `Light` / `Spot`: `Type`, `Position (X/Y)`, `Depth & angle (Z / °)` or `Aim at (X/Y/Z)`,
 *   `Effect (Intensity / Temp K)` + `Color`, `Cone (Angle / Soft)`, `Range (Reach)`,
 *   `Shadows (Strength / Soft)`, and bottom `Lights` scene list with `+ Add light` 4-type menu.
 */
export function RoomLightInspector({ compId, shot, mode, light }: RoomLightInspectorProps) {
  const mutate = useDocumentStore((s) => s.mutate);
  const clearSelection = useEditorUIStore((s) => s.clearSelection);
  const selectLight = useEditorUIStore((s) => s.selectLight);
  const selectRoom = useEditorUIStore((s) => s.selectRoom);

  const updateShot = (label: string, fn: (s: ShotNode) => void) => {
    mutate(label, (draft) => {
      const target = draft.canvas.comps
        .find((c) => c.id === compId)
        ?.shots.find((s) => s.id === shot.id);
      if (target) fn(target);
    });
  };

  const renderLightsSceneList = () => (
    <div className="space-y-1.5 border-t border-border pt-2.5">
      <div className="flex items-center justify-between">
        <span className="text-[11px] font-semibold">Lights</span>
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <Button data-ui="sidebar.lights.add" size="icon-sm" variant="ghost" aria-label="Add light">
              <Icon name="plus" size={12} />
            </Button>
          </DropdownMenuTrigger>
          <DropdownMenuContent align="end" className="w-36">
            {!shot.room.enabled ? (
              <DropdownMenuItem
                onSelect={() => {
                  updateShot('Add Room light', (s) => {
                    s.room.enabled = true;
                  });
                  selectRoom();
                }}
              >
                <Icon name="room-lamp" size={13} className="text-[var(--color-light-key)]" />
                <span>Room</span>
              </DropdownMenuItem>
            ) : null}
            {LIGHT_ADD_OPTIONS.map((opt) => (
              <DropdownMenuItem
                key={opt.type}
                onSelect={() => {
                  const next = createDefaultLight(opt.type);
                  updateShot(`Add ${opt.type} light`, (s) => {
                    s.lights.push(next);
                  });
                  selectLight(next.id);
                }}
              >
                <Icon name={opt.icon} size={13} className="text-[var(--color-light-key)]" />
                <span>{opt.type}</span>
              </DropdownMenuItem>
            ))}
          </DropdownMenuContent>
        </DropdownMenu>
      </div>

      {/* Room row */}
      <div
        className={`flex h-7 items-center justify-between rounded-sm px-1.5 ${
          mode === 'room' ? 'bg-primary/15 text-foreground' : 'hover:bg-sidebar-accent'
        }`}
      >
        <button
          type="button"
          onClick={() => selectRoom()}
          className="flex flex-1 cursor-pointer items-center gap-2 text-left"
        >
          <Icon name="room-lamp" size={13} className="text-[var(--color-light-key)]" />
          <span className={shot.room.enabled ? '' : 'opacity-45 line-through'}>Room</span>
        </button>
        <Button
          size="icon-sm"
          variant="ghost"
          aria-label={shot.room.enabled ? 'Remove room' : 'Add room'}
          onClick={() => {
            const nextEnabled = !shot.room.enabled;
            updateShot(nextEnabled ? 'Enable room' : 'Remove room', (s) => {
              s.room.enabled = nextEnabled;
            });
            if (!nextEnabled && mode === 'room') clearSelection();
          }}
        >
          <Icon name={shot.room.enabled ? 'minus' : 'plus'} size={12} />
        </Button>
      </div>

      {/* Scene lights list */}
      {shot.lights.map((item) => (
        <div
          key={item.id}
          className={`flex h-7 items-center justify-between rounded-sm px-1.5 ${
            light && item.id === light.id ? 'bg-primary/15 text-foreground' : 'hover:bg-sidebar-accent'
          }`}
        >
          <button
            type="button"
            data-ui="sidebar.scene-light.select"
            onClick={() => selectLight(item.id)}
            className="flex flex-1 cursor-pointer items-center gap-2 text-left"
          >
            <Icon name="light-bulb" size={13} className="text-[var(--color-light-key)]" />
            <span className={`truncate ${item.visible ? '' : 'opacity-45 line-through'}`}>{item.name}</span>
          </button>
          <div className="flex items-center gap-0.5">
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label={item.visible ? `Hide ${item.name}` : `Show ${item.name}`}
              onClick={() =>
                updateShot(`Toggle ${item.name}`, (s) => {
                  const target = s.lights.find((x) => x.id === item.id);
                  if (target) target.visible = !target.visible;
                })
              }
            >
              <Icon name={item.visible ? 'eye' : 'eye-off'} size={12} />
            </Button>
            <Button
              data-ui="sidebar.scene-light.remove"
              size="icon-sm"
              variant="ghost"
              aria-label={`Remove ${item.name}`}
              onClick={() => {
                updateShot(`Remove ${item.name}`, (s) => {
                  s.lights = s.lights.filter((x) => x.id !== item.id);
                });
                if (light && item.id === light.id) clearSelection();
              }}
            >
              <Icon name="minus" size={12} />
            </Button>
          </div>
        </div>
      ))}
    </div>
  );

  if (mode === 'room') {
    return (
      <div className="space-y-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-foreground">Room</span>
          <Button
            data-ui="sidebar.section.remove"
            size="icon-sm"
            variant="ghost"
            aria-label="Remove room"
            onClick={() => {
              updateShot('Remove room', (s) => {
                s.room.enabled = false;
              });
              clearSelection();
            }}
          >
            <Icon name="x" size={12} />
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <Icon name="room-lamp" size={14} className="shrink-0 text-[var(--color-light-key)]" />
          <NumberField
            prefix="Ambience"
            unit="%"
            value={shot.room.ambience}
            min={0}
            max={200}
            onChange={(ambience) => updateShot('Room ambience', (s) => { s.room.ambience = ambience; })}
            className="flex-1"
          />
        </div>

        <div className="space-y-1">
          <label className="text-[11px] text-muted-foreground">Environment</label>
          <select
            aria-label="Room environment"
            value={shot.room.environment}
            onChange={(e) =>
              updateShot('Room environment', (s) => {
                s.room.environment = e.target.value as RoomEnvironmentId;
              })
            }
            className="h-6 w-full rounded-sm bg-secondary px-1.5 text-xs text-foreground outline-none"
          >
            {ALL_ROOM_ENVIRONMENTS.map((env) => (
              <option key={env} value={env}>
                {env}
              </option>
            ))}
          </select>
        </div>

        {renderLightsSceneList()}
      </div>
    );
  }

  if (!light) return null;

  const updateLight = (label: string, fn: (l: LightActor) => void) => {
    updateShot(label, (s) => {
      const target = s.lights.find((item) => item.id === light.id);
      if (target) fn(target);
    });
  };

  return (
    <div className="space-y-3 text-xs">
      {/* Header + Visibility + Remove Light */}
      <div className="flex items-center justify-between">
        <span className="font-semibold text-foreground">{light.name}</span>
        <div className="flex items-center gap-0.5">
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={light.visible ? 'Hide light' : 'Show light'}
            onClick={() => updateLight('Toggle light visibility', (l) => { l.visible = !l.visible; })}
          >
            <Icon name={light.visible ? 'eye' : 'eye-off'} size={12} />
          </Button>
          <Button
            data-ui="sidebar.section.remove"
            size="icon-sm"
            variant="ghost"
            aria-label="Remove light"
            onClick={() => {
              updateShot('Remove light', (s) => {
                s.lights = s.lights.filter((item) => item.id !== light.id);
              });
              clearSelection();
            }}
          >
            <Icon name="x" size={12} />
          </Button>
        </div>
      </div>

      {/* Type */}
      <div className="space-y-1">
        <label className="text-[11px] text-muted-foreground">Type</label>
        <select
          aria-label="Light type"
          value={light.type}
          onChange={(e) =>
            updateLight('Change light type', (l) => {
              l.type = e.target.value as LightType;
              l.name = l.type;
            })
          }
          className="h-6 w-full rounded-sm bg-secondary px-1.5 text-xs text-foreground outline-none"
        >
          {(['Spot', 'Point', 'Area', 'Sun'] as const).map((t) => (
            <option key={t} value={t}>
              {t}
            </option>
          ))}
        </select>
      </div>

      {/* Position (X, Y) */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold">Position</span>
        <div className="grid grid-cols-2 gap-1.5">
          <NumberField prefix="X" value={light.position.x} step={0.1} onChange={(x) => updateLight('Light X', (l) => { l.position.x = x; })} />
          <NumberField prefix="Y" value={light.position.y} step={0.1} onChange={(y) => updateLight('Light Y', (l) => { l.position.y = y; })} />
        </div>
      </div>

      {/* Depth & Angle (Light) OR Depth + Aim at (Spot) */}
      {light.type === 'Spot' ? (
        <>
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold">Depth</span>
            <NumberField prefix="Z" value={light.position.z} step={0.1} onChange={(z) => updateLight('Light Z', (l) => { l.position.z = z; })} />
          </div>
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold">Aim at</span>
            <div className="grid grid-cols-3 gap-1">
              <NumberField prefix="X" value={light.aimAt.x} step={0.1} onChange={(x) => updateLight('Aim X', (l) => { l.aimAt.x = x; })} />
              <NumberField prefix="Y" value={light.aimAt.y} step={0.1} onChange={(y) => updateLight('Aim Y', (l) => { l.aimAt.y = y; })} />
              <NumberField prefix="Z" value={light.aimAt.z} step={0.1} onChange={(z) => updateLight('Aim Z', (l) => { l.aimAt.z = z; })} />
            </div>
          </div>
        </>
      ) : (
        <div className="space-y-1.5">
          <span className="text-[11px] font-semibold">Depth &amp; angle</span>
          <div className="grid grid-cols-2 gap-1.5">
            <NumberField prefix="Z" value={light.position.z} step={0.1} onChange={(z) => updateLight('Light Z', (l) => { l.position.z = z; })} />
            <div className="flex items-center gap-1">
              <Icon name="angle" size={12} className="shrink-0 text-muted-foreground" />
              <NumberField unit="°" value={light.angle} min={-180} max={180} step={1} onChange={(angle) => updateLight('Light angle', (l) => { l.angle = angle; })} className="flex-1" />
            </div>
          </div>
        </div>
      )}

      {/* Effect (Intensity + Temperature K) & Color */}
      <div className="space-y-1.5">
        <span className="text-[11px] font-semibold">Effect</span>
        <div className="grid grid-cols-2 gap-1.5">
          <div className="flex items-center gap-1">
            <Icon name="sun" size={12} className="shrink-0 text-muted-foreground" />
            <NumberField value={light.intensity} min={0} max={20} step={0.1} onChange={(intensity) => updateLight('Light intensity', (l) => { l.intensity = intensity; })} className="flex-1" />
          </div>
          <div className="flex items-center gap-1">
            <Icon name="temperature" size={12} className="shrink-0 text-muted-foreground" />
            <NumberField unit="K" value={light.temperature} min={1000} max={15000} step={100} onChange={(temperature) => updateLight('Light temp', (l) => { l.temperature = temperature; })} className="flex-1" />
          </div>
        </div>
        <ColorRow hex={light.color} onChangeHex={(color) => updateLight('Light color', (l) => { l.color = color; })} />
      </div>

      {/* Cone & Range (Spot) */}
      {light.type === 'Spot' ? (
        <>
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold">Cone</span>
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField prefix="Angle" unit="°" value={light.coneAngle} min={5} max={85} onChange={(coneAngle) => updateLight('Cone angle', (l) => { l.coneAngle = coneAngle; })} />
              <NumberField prefix="Soft" unit="%" value={light.coneSoft} min={0} max={100} onChange={(coneSoft) => updateLight('Cone soft', (l) => { l.coneSoft = coneSoft; })} />
            </div>
          </div>
          <div className="space-y-1.5">
            <span className="text-[11px] font-semibold">Range</span>
            <NumberField prefix="Reach" value={light.reach} min={0} max={50} onChange={(reach) => updateLight('Light reach', (l) => { l.reach = reach; })} />
          </div>
        </>
      ) : null}

      {/* Shadows */}
      <div className="space-y-1.5 border-t border-border pt-2">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-semibold">Shadows</span>
          <Button
            size="icon-sm"
            variant="ghost"
            aria-label={light.shadows.enabled ? 'Disable Shadows' : 'Enable Shadows'}
            onClick={() => updateLight('Toggle shadows', (l) => { l.shadows.enabled = !l.shadows.enabled; })}
          >
            <Icon name={light.shadows.enabled ? 'minus' : 'plus'} size={12} />
          </Button>
        </div>
        {light.shadows.enabled ? (
          <div className="grid grid-cols-2 gap-1.5">
            <NumberField prefix="Strength" unit="%" value={light.shadows.strength} min={0} max={100} onChange={(strength) => updateLight('Shadow strength', (l) => { l.shadows.strength = strength; })} />
            <NumberField prefix="Soft" unit="%" value={light.shadows.soft} min={0} max={100} onChange={(soft) => updateLight('Shadow soft', (l) => { l.shadows.soft = soft; })} />
          </div>
        ) : null}
      </div>

      {/* Lights Scene List (`Add light` menu + `Room` + scene lights) */}
      {renderLightsSceneList()}
    </div>
  );
}
