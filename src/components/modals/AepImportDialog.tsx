import { useRef, useState, type DragEvent } from 'react';
import { toast } from 'sonner';
import { Badge } from '@/components/ui/Badge';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { importFigmaFrame, type FigmaNodeInput } from '@/importers/figma-importer';
import { createDefaultComp } from '@/model/factories';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export function AepImportDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const fileRef = useRef<HTMLInputElement>(null);
  const [dragging, setDragging] = useState(false);
  const mutate = useDocumentStore((s) => s.mutate);
  const setActiveComp = useEditorUIStore((s) => s.setActiveComp);

  const handleFile = async (file: File | undefined) => {
    if (!file) return;
    if (file.name.toLowerCase().endsWith('.json')) {
      try {
        const parsed = JSON.parse(await file.text()) as FigmaNodeInput;
        const imported = importFigmaFrame(parsed);
        mutate(`Import Figma ${imported.name}`, (d) => {
          d.canvas.comps.push(imported);
        });
        setActiveComp(imported.id);
        toast.success(`Imported Figma screen "${imported.name}" (${imported.shots[0].layers.length} layers)`);
        onOpenChange(false);
        return;
      } catch {
        toast.error('Invalid Figma JSON file');
        return;
      }
    }

    const comp = createDefaultComp(file.name.replace(/\.(aep|zip)$/i, ''));
    mutate(`Import ${file.name}`, (d) => {
      d.canvas.comps.push(comp);
    });
    setActiveComp(comp.id);
    toast.success(`Imported "${file.name}" into new Comp`);
    onOpenChange(false);
  };

  const onDrop = (e: DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragging(false);
    void handleFile(e.dataTransfer.files?.[0]);
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md space-y-4 text-xs">
        <DialogHeader>
          <div className="flex items-center gap-2">
            <DialogTitle>Open an After Effects project</DialogTitle>
            <Badge variant="primary">Beta</Badge>
          </div>
        </DialogHeader>

        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={onDrop}
          className={`flex flex-col items-center justify-center gap-3 rounded-lg border border-dashed p-8 text-center transition-colors ${
            dragging ? 'border-primary bg-primary/10' : 'border-border bg-secondary/40'
          }`}
        >
          <p className="text-muted-foreground">Drop a .aep, its project folder, a zip, or Figma .json</p>
          <div className="flex items-center gap-2">
            <Button size="sm" variant="secondary" onClick={() => fileRef.current?.click()}>
              Choose folder
            </Button>
            <Button size="sm" variant="primary" onClick={() => fileRef.current?.click()}>
              Choose file
            </Button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept=".aep,.zip,.json"
            onChange={(e) => {
              void handleFile(e.target.files?.[0]);
              e.target.value = '';
            }}
            className="hidden"
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}
