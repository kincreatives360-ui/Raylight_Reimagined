import { useState } from 'react';
import { toast } from 'sonner';
import { Button } from '@/components/ui/Button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/Dialog';
import { Input } from '@/components/ui/Input';
import { Select } from '@/components/ui/Select';
import { useSharePublishStore } from '@/stores/share-publish-store';

export interface ShareModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  projectId: string;
}

export function ShareModal({ open, onOpenChange, projectId }: ShareModalProps) {
  const [emailsInput, setEmailsInput] = useState('');
  const visibility = useSharePublishStore((s) => s.visibility);
  const setVisibility = useSharePublishStore((s) => s.setVisibility);
  const inviteRole = useSharePublishStore((s) => s.inviteRole);
  const setInviteRole = useSharePublishStore((s) => s.setInviteRole);
  const inviteEmails = useSharePublishStore((s) => s.inviteEmails);
  const invitedEmails = useSharePublishStore((s) => s.invitedEmails);
  const publishedTemplateId = useSharePublishStore((s) => s.publishedTemplateId);
  const setPublishedTemplateId = useSharePublishStore((s) => s.setPublishedTemplateId);

  const copyUrl = (suffix = '') => {
    const url = `${window.location.origin}/editor/${projectId}${suffix}`;
    navigator.clipboard?.writeText(url).catch(() => {});
    toast.success('Link copied to clipboard');
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md space-y-4 text-xs">
        <DialogHeader>
          <DialogTitle>Share this file</DialogTitle>
          <Button data-ui="share.copy-link" size="xs" variant="secondary" onClick={() => copyUrl()}>
            Copy link
          </Button>
        </DialogHeader>

        {/* Invite Row */}
        <div className="flex items-center gap-1.5">
          <Input
            data-ui="share.invite.emails"
            placeholder="Add comma separated emails to invite"
            value={emailsInput}
            onChange={(e) => setEmailsInput(e.target.value)}
            className="flex-1"
          />
          <Select
            dataUi="share.invite.role"
            ariaLabel="Invite role"
            value={inviteRole}
            options={[
              { value: 'can-edit', label: 'can edit' },
              { value: 'can-view', label: 'can view' },
            ]}
            onValueChange={(val) => setInviteRole(val as 'can-edit' | 'can-view')}
            align="end"
            className="h-6 w-24 text-[11px]"
          />
          <Button
            data-ui="share.invite.send"
            size="xs"
            variant="primary"
            onClick={() => {
              const count = inviteEmails(emailsInput);
              if (count > 0) {
                toast.success(`Invited ${count} collaborator(s)`);
                setEmailsInput('');
              }
            }}
          >
            Invite
          </Button>
        </div>

        {/* Who Has Access */}
        <div className="space-y-2 border-t border-border pt-3">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-foreground">Who has access</span>
            <Select
              dataUi="share.visibility.open"
              ariaLabel="Link access"
              value={visibility}
              options={[
                { value: 'none', label: 'Anyone: no access' },
                { value: 'view', label: 'Anyone: can view' },
                { value: 'edit', label: 'Anyone: can edit' },
              ]}
              onValueChange={(val) => setVisibility(val as 'none' | 'view' | 'edit')}
              align="end"
              className="h-6 w-36 text-[11px]"
            />
          </div>

          <div className="grid grid-cols-2 gap-1.5 pt-1">
            <Button data-ui="share.copy-edit-link" size="xs" variant="secondary" onClick={() => copyUrl('?mode=edit')}>
              Copy edit link
            </Button>
            <Button data-ui="share.copy-remix-link" size="xs" variant="secondary" onClick={() => copyUrl('?remix=1')}>
              Copy remix link
            </Button>
          </div>

          <Button
            data-ui="share.publish-template"
            size="xs"
            variant="outline"
            className="w-full"
            onClick={() => {
              setPublishedTemplateId(`tpl_${projectId}`);
              toast.success('Published as template');
            }}
          >
            {publishedTemplateId ? `Published (${publishedTemplateId})` : 'Publish as template'}
          </Button>

          {invitedEmails.length > 0 ? (
            <div className="space-y-1 border-t border-border pt-2">
              <div className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                Invited ({invitedEmails.length})
              </div>
              {invitedEmails.map((inv, idx) => (
                <div key={`${inv.email}-${idx}`} className="flex items-center justify-between text-[11px]">
                  <span className="truncate text-foreground">{inv.email}</span>
                  <span className="text-muted-foreground">{inv.role === 'can-edit' ? 'can edit' : 'can view'}</span>
                </div>
              ))}
            </div>
          ) : null}
        </div>
      </DialogContent>
    </Dialog>
  );
}
