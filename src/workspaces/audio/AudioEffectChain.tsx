import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { Select } from '@/components/ui/Select';
import { Slider } from '@/components/ui/Slider';
import { useDawStore, type DawEffectType } from '@/stores/daw-store';

/**
 * Right-hand `<aside>` Web Audio Effect Chain (`EQ`, `Compressor`, `Reverb`, `Gain`) (Stage S12 F-093).
 */
export function AudioEffectChain() {
  const effects = useDawStore((s) => s.effects);
  const addEffect = useDawStore((s) => s.addEffect);
  const toggleEffect = useDawStore((s) => s.toggleEffect);
  const updateEffectParams = useDawStore((s) => s.updateEffectParams);
  const removeEffect = useDawStore((s) => s.removeEffect);

  return (
    <aside
      data-ui="audio.effect-chain"
      aria-label="Audio effect chain"
      className="flex w-64 shrink-0 flex-col border-l border-border bg-sidebar p-2.5 text-xs"
    >
      <div className="mb-2 flex items-center justify-between">
        <span className="font-semibold text-foreground">Effect chain</span>
        <Select
          ariaLabel="Add audio effect"
          value=""
          placeholder="+ Add FX"
          align="end"
          options={[
            { value: 'EQ', label: 'EQ (Biquad)' },
            { value: 'Compressor', label: 'Compressor' },
            { value: 'Reverb', label: 'Reverb' },
            { value: 'Gain', label: 'Gain' },
          ]}
          onValueChange={(val) => {
            if (val) addEffect(val as DawEffectType);
          }}
          className="h-5 w-24 px-1.5 text-[10px]"
        />
      </div>

      <div className="flex-1 space-y-2 overflow-y-auto pr-1">
        {effects.map((fx) => (
          <div
            key={fx.id}
            className={`space-y-2 rounded-md border border-border bg-card p-2 ${
              fx.enabled ? '' : 'opacity-50'
            }`}
          >
            <div className="flex items-center justify-between">
              <span className="font-medium text-foreground">{fx.type}</span>
              <div className="flex items-center gap-0.5">
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Toggle ${fx.type}`}
                  onClick={() => toggleEffect(fx.id)}
                  className="size-5"
                >
                  <Icon name={fx.enabled ? 'eye' : 'eye-off'} size={11} />
                </Button>
                <Button
                  size="icon-sm"
                  variant="ghost"
                  aria-label={`Remove ${fx.type}`}
                  onClick={() => removeEffect(fx.id)}
                  className="size-5"
                >
                  <Icon name="x" size={11} />
                </Button>
              </div>
            </div>

            {fx.type === 'EQ' ? (
              <div className="space-y-1.5 text-[10px]">
                <div className="flex justify-between text-muted-foreground">
                  <span>Freq</span>
                  <span className="font-mono">{fx.param1} Hz</span>
                </div>
                <Slider
                  value={[fx.param1]}
                  min={80}
                  max={12000}
                  step={40}
                  onValueChange={([v]) => updateEffectParams(fx.id, v, fx.param2)}
                />
                <div className="flex justify-between text-muted-foreground">
                  <span>Gain</span>
                  <span className="font-mono">{fx.param2 > 0 ? `+${fx.param2}` : fx.param2} dB</span>
                </div>
                <Slider
                  value={[fx.param2]}
                  min={-12}
                  max={12}
                  step={0.5}
                  onValueChange={([v]) => updateEffectParams(fx.id, fx.param1, v)}
                />
              </div>
            ) : fx.type === 'Compressor' ? (
              <div className="space-y-1.5 text-[10px]">
                <div className="flex justify-between text-muted-foreground">
                  <span>Threshold</span>
                  <span className="font-mono">{fx.param1} dB</span>
                </div>
                <Slider
                  value={[fx.param1]}
                  min={-48}
                  max={0}
                  step={1}
                  onValueChange={([v]) => updateEffectParams(fx.id, v, fx.param2)}
                />
                <div className="flex justify-between text-muted-foreground">
                  <span>Ratio</span>
                  <span className="font-mono">{fx.param2}:1</span>
                </div>
                <Slider
                  value={[fx.param2]}
                  min={1}
                  max={20}
                  step={0.5}
                  onValueChange={([v]) => updateEffectParams(fx.id, fx.param1, v)}
                />
              </div>
            ) : (
              <div className="space-y-1.5 text-[10px]">
                <div className="flex justify-between text-muted-foreground">
                  <span>{fx.type === 'Reverb' ? 'Mix' : 'Gain'}</span>
                  <span className="font-mono">
                    {fx.param1}
                    {fx.type === 'Reverb' ? '%' : ' dB'}
                  </span>
                </div>
                <Slider
                  value={[fx.param1]}
                  min={fx.type === 'Reverb' ? 0 : -24}
                  max={fx.type === 'Reverb' ? 100 : 12}
                  step={1}
                  onValueChange={([v]) => updateEffectParams(fx.id, v, fx.param2)}
                />
              </div>
            )}
          </div>
        ))}
      </div>
    </aside>
  );
}
