import { create } from 'zustand';

export interface SharePublishState {
  visibility: 'none' | 'view' | 'edit';
  inviteRole: 'can-edit' | 'can-view';
  publishedTemplateId: string | null;
  invitedEmails: Array<{ email: string; role: 'can-edit' | 'can-view' }>;

  setVisibility: (v: 'none' | 'view' | 'edit') => void;
  setInviteRole: (r: 'can-edit' | 'can-view') => void;
  inviteEmails: (commaSeparated: string) => number;
  setPublishedTemplateId: (id: string | null) => void;
}

export const useSharePublishStore = create<SharePublishState>((set, get) => ({
  visibility: 'none',
  inviteRole: 'can-edit',
  publishedTemplateId: null,
  invitedEmails: [],

  setVisibility: (visibility) => set({ visibility }),
  setInviteRole: (inviteRole) => set({ inviteRole }),
  inviteEmails: (commaSeparated) => {
    const emails = commaSeparated
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.includes('@'));
    if (emails.length === 0) return 0;
    const role = get().inviteRole;
    set((state) => ({
      invitedEmails: [...state.invitedEmails, ...emails.map((email) => ({ email, role }))],
    }));
    return emails.length;
  },
  setPublishedTemplateId: (publishedTemplateId) => set({ publishedTemplateId }),
}));
