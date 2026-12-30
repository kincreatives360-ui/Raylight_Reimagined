import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { useCreateStudioStore, type GenerationItem } from '@/stores/create-studio-store';

export interface GenerationGalleryProps {
  onInsertIntoCanvas: (item: GenerationItem) => void;
}

/**
 * Searchable & filterable Visual Generation Gallery (Image & Video) for Stage S11 F-084.
 */
export function GenerationGallery({ onInsertIntoCanvas }: GenerationGalleryProps) {
  const generations = useCreateStudioStore((s) => s.generations);
  const searchQuery = useCreateStudioStore((s) => s.searchQuery);
  const typeFilter = useCreateStudioStore((s) => s.typeFilter);
  const removeGeneration = useCreateStudioStore((s) => s.removeGeneration);

  const visualItems = generations.filter((item) => {
    if (item.kind !== 'image' && item.kind !== 'video') return false;
    if (typeFilter !== 'all' && item.kind !== typeFilter) return false;
    const q = searchQuery.trim().toLowerCase();
    if (q && !item.prompt.toLowerCase().includes(q)) return false;
    return true;
  });

  if (visualItems.length === 0) {
    return (
      <div
        data-ui="generate.gallery.empty"
        className="flex flex-1 flex-col items-center justify-center gap-2 p-8 text-center"
      >
        <div className="flex size-10 items-center justify-center rounded-xl border border-border bg-card text-muted-foreground">
          <Icon name="image" size={18} />
        </div>
        <div className="text-sm font-medium text-foreground">No generations yet</div>
        <p className="max-w-xs text-xs text-muted-foreground">
          Describe an image or video below to generate assets and insert them directly into your Canvas shot.
        </p>
      </div>
    );
  }

  return (
    <ScrollArea className="flex-1 p-4">
      <div
        data-ui="generate.gallery.grid"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        {visualItems.map((item) => (
          <div
            key={item.id}
            data-ui="generate.gallery.card"
            className="group flex flex-col overflow-hidden rounded-lg border border-border bg-card shadow-sm transition-colors hover:border-primary/60"
          >
            <div className="relative aspect-video w-full overflow-hidden bg-black">
              <img
                src={item.previewUrl}
                alt={item.prompt}
                className="h-full w-full object-cover"
              />
              <div className="absolute left-2 top-2 flex items-center gap-1">
                <Badge variant="primary" className="uppercase">
                  {item.kind}
                </Badge>
                {item.metadata.shape ? <Badge variant="muted">{item.metadata.shape}</Badge> : null}
                {item.metadata.durationSec ? (
                  <Badge variant="muted">{item.metadata.durationSec}s</Badge>
                ) : null}
              </div>
              <Button
                size="icon-sm"
                variant="secondary"
                aria-label="Delete generation"
                onClick={() => removeGeneration(item.id)}
                className="absolute right-2 top-2 opacity-0 transition-opacity group-hover:opacity-100"
              >
                <Icon name="x" size={11} />
              </Button>
            </div>

            <div className="flex flex-1 flex-col justify-between gap-2 p-2.5 text-xs">
              <p className="line-clamp-2 text-foreground/90">{item.prompt}</p>
              <div className="flex items-center justify-between gap-2">
                <span className="font-mono text-[10px] text-muted-foreground">
                  {item.metadata.model ?? (item.metadata.sound ? 'Sound On' : 'Sound Off')} · {item.creditsCost} cr
                </span>
                <Button
                  data-ui="generate.gallery.insert"
                  size="xs"
                  variant="primary"
                  onClick={() => onInsertIntoCanvas(item)}
                >
                  Insert into Canvas
                </Button>
              </div>
            </div>
          </div>
        ))}
      </div>
    </ScrollArea>
  );
}
