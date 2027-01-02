import { useState, type KeyboardEvent } from 'react';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ScrollArea } from '@/components/ui/ScrollArea';
import { flattenOrderedLayerIds, findLayerById } from '@/lib/layer-tree-ops';
import type { CompNode } from '@/model/project-document';
import {
  IRIS_PROMPT_CHIPS,
  IRIS_SLASH_COMMANDS,
  useAgentsStore,
} from '@/stores/agents-store';

export interface IrisChatPanelProps {
  activeComp: CompNode | null;
  compact?: boolean;
}

/**
 * Shared Iris AI Agent conversational panel used in both the Canvas Left Sidebar (`agent` tab)
 * and the full-screen `Agents (⌥2)` workspace (`?view=agents`).
 */
export function IrisChatPanel({ activeComp, compact = false }: IrisChatPanelProps) {
  const chats = useAgentsStore((s) => s.chats);
  const activeChatId = useAgentsStore((s) => s.activeChatId);
  const newChat = useAgentsStore((s) => s.newChat);
  const sendMessage = useAgentsStore((s) => s.sendMessage);

  const [draft, setDraft] = useState('');
  const activeChat = chats.find((c) => c.id === activeChatId) ?? null;
  const messages = activeChat?.messages ?? [];

  const mentionMatch = draft.match(/@([^\s@]*)$/);
  const slashMatch = draft.match(/^\/([^\s]*)$/);

  const mentionTargets: string[] = [];
  if (activeComp) {
    mentionTargets.push(activeComp.name);
    for (const shot of activeComp.shots) {
      mentionTargets.push(shot.name);
      for (const lid of flattenOrderedLayerIds(shot.layers)) {
        const layer = findLayerById(shot.layers, lid);
        if (layer) mentionTargets.push(layer.name);
      }
    }
  }
  const filteredMentions = mentionMatch
    ? mentionTargets
        .filter((name) => name.toLowerCase().includes(mentionMatch[1].toLowerCase()))
        .slice(0, 6)
    : [];
  const filteredSlash = slashMatch
    ? IRIS_SLASH_COMMANDS.filter((c) =>
        c.command.toLowerCase().includes(slashMatch[0].toLowerCase()),
      )
    : [];

  const submitPrompt = (text = draft) => {
    const trimmed = text.trim();
    if (!trimmed) return;
    sendMessage(activeComp?.id ?? null, trimmed);
    setDraft('');
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLTextAreaElement>) => {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      submitPrompt();
    }
  };

  return (
    <div data-ui="agents.chat-panel" className="flex h-full min-h-0 flex-col text-xs">
      {compact ? (
        <div className="flex h-8 shrink-0 items-center justify-between border-b border-border px-2.5">
          <span className="font-semibold text-foreground">Iris</span>
          <Button
            data-ui="agents.new-chat"
            size="xs"
            variant="ghost"
            onClick={() => newChat()}
            className="h-6 gap-1 px-1.5 text-[11px]"
          >
            <Icon name="plus" size={11} />
            <span>New chat</span>
          </Button>
        </div>
      ) : null}

      <ScrollArea className="flex-1 p-3">
        {messages.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center py-8 text-center">
            <h2 className="text-sm font-semibold text-foreground">What should we make?</h2>
            <p className="mt-1 max-w-xs text-[11px] text-muted-foreground">
              Ask Iris to polish effects, animate the camera, add lighting, or build a shot.
            </p>
            <div className="mt-4 flex flex-wrap justify-center gap-1.5">
              {IRIS_PROMPT_CHIPS.map((chip) => (
                <Button
                  key={chip}
                  data-ui="agents.prompt-chip"
                  size="xs"
                  variant="secondary"
                  onClick={() => submitPrompt(chip)}
                  className="rounded-full text-[11px]"
                >
                  {chip}
                </Button>
              ))}
            </div>
          </div>
        ) : (
          <div className="space-y-2.5">
            {messages.map((msg) => (
              <div
                key={msg.id}
                className={
                  msg.role === 'user'
                    ? 'ml-6 rounded-lg bg-primary/15 px-3 py-2 text-foreground'
                    : 'mr-6 rounded-lg border border-border bg-card px-3 py-2 text-foreground/90'
                }
              >
                <div className="mb-0.5 text-[10px] font-semibold uppercase tracking-wide text-muted-foreground">
                  {msg.role === 'user' ? 'You' : 'Iris'}
                </div>
                <p className="whitespace-pre-wrap leading-relaxed">{msg.text}</p>
              </div>
            ))}
          </div>
        )}
      </ScrollArea>

      {/* Composer with @ mentions and / commands */}
      <div className="relative shrink-0 border-t border-border p-2.5">
        {filteredMentions.length > 0 ? (
          <div
            data-ui="agents.mentions-menu"
            className="mb-1.5 space-y-0.5 rounded-md border border-border bg-popover p-1 shadow-lg"
          >
            {filteredMentions.map((target) => (
              <button
                key={target}
                type="button"
                onClick={() => setDraft((prev) => prev.replace(/@([^\s@]*)$/, `@${target} `))}
                className="flex w-full cursor-pointer items-center justify-between rounded-sm px-2 py-1 text-left text-[11px] hover:bg-sidebar-accent"
              >
                <span>@{target}</span>
              </button>
            ))}
          </div>
        ) : null}

        {filteredSlash.length > 0 ? (
          <div
            data-ui="agents.slash-menu"
            className="mb-1.5 space-y-0.5 rounded-md border border-border bg-popover p-1 shadow-lg"
          >
            {filteredSlash.map((item) => (
              <button
                key={item.command}
                type="button"
                onClick={() => submitPrompt(item.command)}
                className="flex w-full cursor-pointer items-center justify-between gap-2 rounded-sm px-2 py-1 text-left text-[11px] hover:bg-sidebar-accent"
              >
                <span className="font-mono font-semibold text-primary">{item.command}</span>
                <span className="truncate text-[10px] text-muted-foreground">{item.description}</span>
              </button>
            ))}
          </div>
        ) : null}

        <div className="flex items-end gap-1.5 rounded-lg border border-border bg-secondary/50 p-1.5">
          <textarea
            data-ui="agents.composer"
            rows={2}
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={handleKeyDown}
            placeholder="Ask anything. @ to mention, / commands"
            className="min-h-8 flex-1 resize-none bg-transparent px-1 text-xs text-foreground outline-none placeholder:text-muted-foreground"
          />
          <Button
            data-ui="agents.send"
            size="icon-sm"
            variant="primary"
            aria-label="Send message"
            disabled={!draft.trim()}
            onClick={() => submitPrompt()}
          >
            <Icon name="chevron-right" size={13} />
          </Button>
        </div>
      </div>
    </div>
  );
}
