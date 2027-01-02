import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { ScrollArea } from '@/components/ui/ScrollArea';

const SHORTCUT_CATEGORIES: ReadonlyArray<{ title: string; items: ReadonlyArray<[string, string]> }> = [
  { title: 'Workspaces', items: [['Canvas', '⌥1'], ['Create', '⌥2'], ['Audio', '⌥3'], ['Video', '⌥4']] },
  { title: 'Canvas and comps', items: [['Comp tool', 'F'], ['Screen tool', '⌥F'], ['Frame tool', 'F (in comp) / ⇧R (canvas)'], ['Orbit tool', '⇧F'], ['Line tool', 'N'], ['Sidekick', '/'], ['Effects layer', 'E'], ['Open comp', 'Enter'], ['Back to canvas', 'Esc'], ['Zoom fit / 100%', '⇧1 / ⌘0'], ['Layout guides', '⇧G'], ['Pixel grid', "⇧'"]] },
  { title: 'Playback', items: [['Play / Pause', 'Space'], ['Shuttle forward (2x/4x/8x)', 'L'], ['Shuttle backward', 'J'], ['Stop / Step', 'K / K+J,L'], ['Bypass grade (Video)', '\\']] },
  { title: 'Navigation', items: [['Start / End', 'Home / End'], ['Nudge playhead', '← / →'], ['Jump 10 frames', '⇧← / ⇧→'], ['Prev / Next shot', '↑ / ↓']] },
  { title: 'Tools', items: [['Select (along plane)', 'V'], ['Move (screen space)', 'G'], ['Scale / Tilt / Hand', 'K / Y / H'], ['Cut / Split layers', '⇧C / X'], ['Animate / Text / Rect / Ellipse', '⇧A / T / R / O'], ['Comment / Eyedropper', 'C / I']] },
  { title: 'Editing', items: [['Split selected / all', '⌘B / ⌘⇧B'], ['Trim in / out', 'Q / W'], ['Slide 1f / 5f', '⌥, / ⌥.'], ['Stagger clips', '⌥ Drag'], ['Add marker', 'M'], ['Next / Prev marker', '⇧M / ⌘⇧M']] },
  { title: 'Number fields', items: [['Scrub value', 'Drag label'], ['10× faster / 0.1× slower', '⇧ / ⌥ Drag'], ['Cancel scrub', 'Esc'], ['Math expressions', '100/4, 50%, +10']] },
  { title: 'Layers & Align', items: [['Group / Ungroup', '⌘G / ⌘⇧G'], ['Nudge 1px / 10px', '←↑↓→ / ⇧←↑↓→'], ['Flip horizontal / vertical', '⇧H / ⇧V'], ['Hide / Lock', '⌘⇧H / ⇧⌘L'], ['Front / Back', '⌘] / ⌘['], ['Move onto one plane', '⌥P'], ['Version snapshot', '⌘⌥S']] },
  { title: 'General', items: [['Undo / Redo', '⌘Z / ⌘⇧Z'], ['Duplicate', '⌘D'], ['Copy / Cut / Paste', '⌘C / ⌘X / ⌘V'], ['Command menu', '⌘K']] },
];

export function KeyboardShortcutsDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl text-xs">
        <DialogHeader>
          <DialogTitle>Keyboard shortcuts</DialogTitle>
        </DialogHeader>
        <ScrollArea className="max-h-[420px] pr-3">
          <div className="grid grid-cols-2 gap-4">
            {SHORTCUT_CATEGORIES.map((cat) => (
              <div key={cat.title} className="space-y-1.5">
                <div className="font-semibold text-foreground">{cat.title}</div>
                {cat.items.map(([label, keys]) => (
                  <div key={label} className="flex items-center justify-between gap-2 text-[11px]">
                    <span className="text-muted-foreground">{label}</span>
                    <kbd className="rounded-xs bg-secondary px-1.5 py-0.5 font-mono text-[10px] text-foreground">
                      {keys}
                    </kbd>
                  </div>
                ))}
              </div>
            ))}
          </div>
        </ScrollArea>
      </DialogContent>
    </Dialog>
  );
}
