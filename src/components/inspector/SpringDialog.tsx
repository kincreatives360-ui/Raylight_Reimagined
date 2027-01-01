import { useRef } from 'react';
import { Button } from '@/components/ui/Button';
import { NumberField } from '@/components/ui/NumberField';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/Popover';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/Tabs';
import {
  DEFAULT_PHYSICS_SPRING,
  DEFAULT_SIMPLE_SPRING,
  evaluatePhysicsSpring,
  evaluateSimpleSpring,
  physicsToSimpleSpring,
  simpleSpringToPhysics,
} from '@/engine/animation/spring';
import type { EasingConfig } from '@/model/project-document';

export interface SpringDialogProps {
  easing: EasingConfig;
  onChange: (next: EasingConfig) => void;
}

export function SpringDialog({ easing, onChange }: SpringDialogProps) {
  const simpleMemoryRef = useRef<Pick<typeof DEFAULT_SIMPLE_SPRING, 'travel' | 'where'>>(DEFAULT_SIMPLE_SPRING);
  const simple =
    easing.kind === 'spring-simple'
      ? easing
      : easing.kind === 'spring-physics'
        ? { kind: 'spring-simple' as const, ...physicsToSimpleSpring(easing) }
        : { kind: 'spring-simple' as const, ...DEFAULT_SIMPLE_SPRING };
  if (easing.kind === 'spring-simple') {
    simpleMemoryRef.current = { travel: simple.travel, where: simple.where };
  }

  const physics =
    easing.kind === 'spring-physics'
      ? easing
      : easing.kind === 'spring-simple'
        ? { kind: 'spring-physics' as const, ...simpleSpringToPhysics(easing) }
        : { kind: 'spring-physics' as const, ...DEFAULT_PHYSICS_SPRING };

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="xs" variant="secondary" aria-label="Spring">
          Spring
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="w-64 space-y-3 p-3 text-xs">
        <div className="flex items-center justify-between">
          <span className="font-semibold text-foreground">Spring</span>
          <Button
            size="xs"
            variant="ghost"
            onClick={() => {
              simpleMemoryRef.current = { travel: DEFAULT_SIMPLE_SPRING.travel, where: DEFAULT_SIMPLE_SPRING.where };
              onChange({ kind: 'spring-simple', ...DEFAULT_SIMPLE_SPRING });
            }}
          >
            Reset
          </Button>
        </div>

        {/* Live Spring Overshoot Curve Preview */}
        <svg viewBox="0 0 120 56" className="h-14 w-full rounded-md border border-border bg-background">
          <line x1="6" y1="16" x2="114" y2="16" stroke="currentColor" className="text-border" strokeDasharray="2 2" />
          <path
            d={Array.from({ length: 41 }, (_, i) => {
              const u = i / 40;
              const yVal =
                easing.kind === 'spring-physics'
                  ? evaluatePhysicsSpring(u, physics)
                  : evaluateSimpleSpring(u, simple);
              const x = (6 + u * 108).toFixed(1);
              const y = (48 - Math.min(1.45, Math.max(-0.2, yVal)) * 32).toFixed(1);
              return `${i === 0 ? 'M' : 'L'}${x} ${y}`;
            }).join(' ')}
            fill="none"
            stroke="var(--primary)"
            strokeWidth="2"
          />
        </svg>

        <Tabs
          value={easing.kind === 'spring-physics' ? 'physics' : 'simple'}
          onValueChange={(tab) => {
            if (tab === 'physics') {
              simpleMemoryRef.current = { travel: simple.travel, where: simple.where };
              onChange({ kind: 'spring-physics', ...simpleSpringToPhysics(simple) });
            } else {
              onChange({ kind: 'spring-simple', ...physicsToSimpleSpring(physics, simpleMemoryRef.current) });
            }
          }}
        >
          <TabsList className="w-full">
            <TabsTrigger value="simple" className="flex-1">
              Simple
            </TabsTrigger>
            <TabsTrigger value="physics" className="flex-1">
              Physics
            </TabsTrigger>
          </TabsList>

          <TabsContent value="simple" className="mt-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                prefix="Bounce"
                unit="%"
                value={simple.bounce}
                min={0}
                max={100}
                onChange={(bounce) => onChange({ ...simple, bounce })}
              />
              <NumberField
                prefix="Count"
                value={simple.bounces}
                min={1}
                max={8}
                onChange={(bounces) => onChange({ ...simple, bounces })}
              />
              <NumberField
                prefix="Travel"
                unit="%"
                value={simple.travel}
                min={0}
                max={200}
                onChange={(travel) => onChange({ ...simple, travel })}
              />
              <NumberField
                prefix="Takeoff"
                unit="%"
                value={simple.takeoff}
                min={0}
                max={100}
                onChange={(takeoff) => onChange({ ...simple, takeoff })}
              />
            </div>

            <div className="space-y-1">
              <label className="text-[11px] text-muted-foreground">Where</label>
              <div className="grid grid-cols-3 gap-1">
                {(['start', 'end', 'both'] as const).map((where) => (
                  <Button
                    key={where}
                    size="xs"
                    variant={simple.where === where ? 'primary' : 'secondary'}
                    onClick={() => onChange({ ...simple, where })}
                    className="capitalize"
                  >
                    {where}
                  </Button>
                ))}
              </div>
            </div>
          </TabsContent>

          <TabsContent value="physics" className="mt-2.5 space-y-2">
            <div className="grid grid-cols-2 gap-1.5">
              <NumberField
                prefix="Stiff"
                value={physics.stiffness}
                min={10}
                max={1000}
                onChange={(stiffness) => onChange({ ...physics, stiffness })}
              />
              <NumberField
                prefix="Damp"
                value={physics.damping}
                min={1}
                max={100}
                step={0.5}
                onChange={(damping) => onChange({ ...physics, damping })}
              />
              <NumberField
                prefix="Mass"
                value={physics.mass}
                min={0.1}
                max={20}
                step={0.1}
                onChange={(mass) => onChange({ ...physics, mass })}
              />
              <NumberField
                prefix="Vel"
                value={physics.velocity}
                min={-50}
                max={50}
                step={0.5}
                onChange={(velocity) => onChange({ ...physics, velocity })}
              />
            </div>
          </TabsContent>
        </Tabs>
      </PopoverContent>
    </Popover>
  );
}
