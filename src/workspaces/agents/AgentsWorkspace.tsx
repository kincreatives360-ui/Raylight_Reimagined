import { toast } from 'sonner';
import { ProjectMenu } from '@/components/sidebar/ProjectMenu';
import { Button } from '@/components/ui/Button';
import { Icon } from '@/components/ui/Icon';
import { ScrollArea } from '@/components/ui/ScrollArea';
import type { CompNode, WorkspaceId } from '@/model/project-document';
import { useAgentsStore } from '@/stores/agents-store';
import { IrisChatPanel } from '@/workspaces/agents/IrisChatPanel';

export interface AgentsWorkspaceProps {
  activeComp: CompNode | null;
  onSwitchWorkspace: (ws: WorkspaceId) => void;
  onNavigateProjects: () => void;
  onNewProject: () => void;
  onDuplicateProject: () => void;
  onOpenSettings: () => void;
  onOpenAepImport: () => void;
}

/**
 * Full-screen `Agents (⌥2)` (`?view=agents`) workspace with chat threads, prompt chips,
 * `@` mentions, and `/` commands. Keeps the Canvas WebGL shell mounted underneath.
 */
export function AgentsWorkspace({
  activeComp,
  onSwitchWorkspace,
  onNavigateProjects,
  onNewProject,
  onDuplicateProject,
  onOpenSettings,
  onOpenAepImport,
}: AgentsWorkspaceProps) {
  const chats = useAgentsStore((s) => s.chats);
  const activeChatId = useAgentsStore((s) => s.activeChatId);
  const newChat = useAgentsStore((s) => s.newChat);
  const selectChat = useAgentsStore((s) => s.selectChat);
  const deleteChat = useAgentsStore((s) => s.deleteChat);

  return (
    <div
      data-ui="workspace.agents"
      className="fixed inset-0 z-40 flex flex-col bg-background text-foreground"
    >
      {/* Topbar */}
      <header className="flex h-10 shrink-0 items-center justify-between border-b border-border bg-sidebar px-2.5">
        <div className="flex items-center gap-2">
          <ProjectMenu
            workspace="agents"
            isVertical9x16={Boolean(activeComp && activeComp.height > activeComp.width)}
            onSwitchWorkspace={onSwitchWorkspace}
            onNavigateProjects={onNavigateProjects}
            onNewProject={onNewProject}
            onDuplicateProject={onDuplicateProject}
            onOpenSettings={onOpenSettings}
            onOpenAepImport={onOpenAepImport}
          />
          <Button
            data-ui="agents.new-chat"
            size="xs"
            variant="secondary"
            onClick={() => newChat()}
            className="gap-1"
          >
            <Icon name="plus" size={12} />
            <span>New chat</span>
          </Button>
        </div>

        <Button
          size="xs"
          variant="ghost"
          onClick={() => onSwitchWorkspace('canvas')}
          className="text-xs text-muted-foreground hover:text-foreground"
        >
          Back to Canvas (⌥1)
        </Button>
      </header>

      {/* Main Split: Chats Sidebar + Iris Conversation */}
      <div className="flex min-h-0 flex-1">
        <aside className="flex w-60 shrink-0 flex-col border-r border-border bg-sidebar">
          <div className="flex h-9 shrink-0 items-center justify-between border-b border-border px-3 text-xs font-semibold">
            <span>Chats</span>
            <Button
              size="icon-sm"
              variant="ghost"
              aria-label="New chat"
              onClick={() => newChat()}
            >
              <Icon name="plus" size={12} />
            </Button>
          </div>

          <ScrollArea className="flex-1 p-2">
            {chats.length === 0 ? (
              <div className="space-y-2 py-8 text-center text-xs text-muted-foreground">
                <p className="font-medium text-foreground/80">No chats yet</p>
                <div className="flex flex-col gap-1.5 px-3">
                  <Button size="xs" variant="primary" onClick={() => newChat()}>
                    Get started
                  </Button>
                  <Button
                    size="xs"
                    variant="secondary"
                    onClick={() => toast.info('Copy the share link to invite collaborators')}
                  >
                    Invite someone
                  </Button>
                </div>
              </div>
            ) : (
              <div className="space-y-1">
                {chats.map((chat) => (
                  <div
                    key={chat.id}
                    className={`group flex h-7 items-center justify-between rounded-sm px-2 text-xs ${
                      chat.id === activeChatId
                        ? 'bg-primary text-white'
                        : 'text-foreground hover:bg-sidebar-accent'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => selectChat(chat.id)}
                      className="min-w-0 flex-1 cursor-pointer truncate text-left"
                    >
                      {chat.title}
                    </button>
                    <button
                      type="button"
                      aria-label={`Delete ${chat.title}`}
                      onClick={() => deleteChat(chat.id)}
                      className="ml-1 opacity-0 transition-opacity hover:opacity-100 group-hover:opacity-75"
                    >
                      <Icon name="x" size={11} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </ScrollArea>
        </aside>

        <main className="flex min-w-0 flex-1 flex-col bg-background">
          <div className="mx-auto flex h-full w-full max-w-2xl flex-col">
            <IrisChatPanel activeComp={activeComp} />
          </div>
        </main>
      </div>
    </div>
  );
}
