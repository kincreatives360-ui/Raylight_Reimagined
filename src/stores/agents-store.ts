import { create } from 'zustand';
import {
  createCameraMoveBlock,
  createDefaultLight,
  createEffectNode,
  createId,
  createLayer,
} from '@/model/factories';
import { useDocumentStore } from '@/stores/document-store';
import { useEditorUIStore } from '@/stores/editor-ui-store';

export interface AgentMessage {
  id: string;
  role: 'user' | 'assistant';
  text: string;
  createdAt: string;
}

export interface AgentChatThread {
  id: string;
  title: string;
  createdAt: string;
  messages: AgentMessage[];
}

export const IRIS_PROMPT_CHIPS = [
  'Tidy and polish',
  'Move the camera',
  'Build a film',
  'Light and look',
  'Music and sound',
] as const;

export const IRIS_SLASH_COMMANDS = [
  { command: '/polish', description: 'Add subtle Bloom & Vignette polish' },
  { command: '/camera', description: 'Add a smooth dolly-in camera move' },
  { command: '/light', description: 'Enable Room + add a Key light' },
  { command: '/film', description: 'Create a title + backdrop shot' },
  { command: '/music', description: 'Switch to Audio workspace (⌥4)' },
  { command: '/new', description: 'Start a fresh chat thread' },
] as const;

interface AgentsState {
  chats: AgentChatThread[];
  activeChatId: string | null;

  newChat: () => string;
  selectChat: (chatId: string) => void;
  deleteChat: (chatId: string) => void;
  sendMessage: (compId: string | null, prompt: string) => void;
}

function executeIrisAction(compId: string | null, rawPrompt: string): string {
  const lower = rawPrompt.toLowerCase();
  const docStore = useDocumentStore.getState();
  const uiStore = useEditorUIStore.getState();
  const comp = compId
    ? docStore.document.canvas.comps.find((c) => c.id === compId)
    : docStore.document.canvas.comps[0];
  const shot =
    comp?.shots.find((s) => s.id === uiStore.activeShotId) ??
    comp?.shots.find((s) => s.id === uiStore.selectedShotId) ??
    comp?.shots[0];

  if (lower.startsWith('/music') || lower.includes('music and sound')) {
    uiStore.setActiveWorkspace('audio');
    return 'Switched to the Audio workspace (⌥4) so you can browse SFX packs or generate a soundtrack.';
  }

  if (!comp || !shot) {
    return 'Open a Comp with at least one shot so I can edit layers, lighting, and camera moves directly.';
  }

  if (lower.startsWith('/camera') || lower.includes('move the camera')) {
    const move = createCameraMoveBlock(0, Math.min(2, shot.duration));
    move.end.zoom = 1.15;
    move.end.orbitX = 12;
    docStore.mutate('Iris: Move the camera', (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id);
      if (!targetShot) return;
      if (!targetShot.camera.moves) targetShot.camera.moves = [];
      targetShot.camera.moves.push(move);
    });
    uiStore.selectCameraMove(move.id, shot.id);
    return `Added a ${move.duration.toFixed(1)}s dolly-orbit camera move to ${shot.name}.`;
  }

  if (lower.startsWith('/light') || lower.includes('light and look')) {
    const key = createDefaultLight('Key light');
    docStore.mutate('Iris: Light and look', (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id);
      if (!targetShot) return;
      targetShot.room.enabled = true;
      targetShot.room.environment = 'Studio';
      targetShot.lights.push(key);
    });
    uiStore.selectLight(key.id);
    return `Enabled Studio Room lighting and added a Key light to ${shot.name}.`;
  }

  if (lower.startsWith('/polish') || lower.includes('tidy and polish')) {
    const fxLayer = createLayer('effects', 'Effects');
    fxLayer.adjustmentEffects = [createEffectNode('Bloom'), createEffectNode('Vignette')];
    docStore.mutate('Iris: Tidy and polish', (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id);
      if (!targetShot) return;
      if (!targetShot.layers.some((l) => l.type === 'effects')) {
        targetShot.layers.unshift(fxLayer);
      }
    });
    return `Added a finishing Effects layer (Bloom + Vignette) to ${shot.name}.`;
  }

  if (lower.startsWith('/film') || lower.includes('build a film')) {
    const title = createLayer('text', 'Title');
    if (title.typography) title.typography.text = comp.name;
    title.clipDuration = shot.duration;
    docStore.mutate('Iris: Build a film', (draft) => {
      const targetShot = draft.canvas.comps
        .find((c) => c.id === comp.id)
        ?.shots.find((s) => s.id === shot.id);
      targetShot?.layers.unshift(title);
    });
    uiStore.selectLayer(title.id);
    return `Created a "${comp.name}" title layer in ${shot.name}. You can refine timing in the Timeline or add more shots.`;
  }

  return `Got it — working on ${shot.name} in ${comp.name} (${shot.layers.length} layer(s), ${shot.lights.length} light(s)). Try /camera, /light, /polish, or /film to apply edits directly.`;
}

export const useAgentsStore = create<AgentsState>((set, get) => ({
  chats: [],
  activeChatId: null,

  newChat: () => {
    const id = createId('chat');
    const thread: AgentChatThread = {
      id,
      title: 'New chat',
      createdAt: new Date().toISOString(),
      messages: [],
    };
    set((s) => ({
      chats: [thread, ...s.chats],
      activeChatId: id,
    }));
    return id;
  },

  selectChat: (activeChatId) => set({ activeChatId }),

  deleteChat: (chatId) =>
    set((s) => {
      const chats = s.chats.filter((c) => c.id !== chatId);
      const activeChatId = s.activeChatId === chatId ? (chats[0]?.id ?? null) : s.activeChatId;
      return { chats, activeChatId };
    }),

  sendMessage: (compId, prompt) => {
    const trimmed = prompt.trim();
    if (!trimmed) return;
    if (trimmed.toLowerCase() === '/new') {
      get().newChat();
      return;
    }

    let chatId = get().activeChatId;
    if (!chatId || !get().chats.some((c) => c.id === chatId)) {
      chatId = get().newChat();
    }

    const now = new Date().toISOString();
    const userMsg: AgentMessage = {
      id: createId('msg'),
      role: 'user',
      text: trimmed,
      createdAt: now,
    };
    const replyText = executeIrisAction(compId, trimmed);
    const assistantMsg: AgentMessage = {
      id: createId('msg'),
      role: 'assistant',
      text: replyText,
      createdAt: new Date().toISOString(),
    };

    set((s) => ({
      chats: s.chats.map((c) => {
        if (c.id !== chatId) return c;
        const title = c.messages.length === 0 ? trimmed.slice(0, 32) : c.title;
        return { ...c, title, messages: [...c.messages, userMsg, assistantMsg] };
      }),
    }));
  },
}));
