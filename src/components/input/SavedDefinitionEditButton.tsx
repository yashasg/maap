import { Button, ConfirmModal, Dropdown, Menu } from '@grafana/ui';
import { type ReactNode, useState } from 'react';
import { useMessages } from '@/components/hooks';
import { useDeleteQuery } from '@/components/hooks/queries/useDeleteQuery';
import { MoreHorizontal } from '@/components/icons';
import { DialogButton } from './DialogButton';

export function SavedDefinitionEditButton({
  id,
  websiteId,
  name,
  type,
  title,
  width,
  height,
  minWidth,
  minHeight,
  children,
  onDelete,
}: {
  id: string;
  websiteId: string;
  name: string;
  type: string;
  title?: ReactNode;
  width?: string;
  height?: string;
  minWidth?: string;
  minHeight?: string;
  onDelete?: () => void;
  children: ({ close }: { close: () => void }) => ReactNode;
}) {
  const { t, labels, messages } = useMessages();
  const [showEdit, setShowEdit] = useState(false);
  const [showDelete, setShowDelete] = useState(false);
  const { mutateAsync, touch } = useDeleteQuery(`/websites/${websiteId}/${type}s/${id}`);

  const handleClose = () => {
    setShowEdit(false);
    setShowDelete(false);
  };

  const handleDelete = async () => {
    await mutateAsync(null, {
      onSuccess: async () => {
        touch(`websites:${type}s`);
        setShowDelete(false);
        onDelete?.();
      },
    });
  };

  const menu = (
    <Menu ariaLabel={t(labels.more)}>
      <Menu.Item label={t(labels.edit)} icon="pen" onClick={() => setShowEdit(true)} />
      <Menu.Item
        label={t(labels.delete)}
        icon="trash-alt"
        destructive
        onClick={() => setShowDelete(true)}
      />
    </Menu>
  );

  return (
    <>
      <Dropdown overlay={menu} placement="bottom-end">
        <Button variant="secondary" fill="text" aria-label={t(labels.more)} aria-haspopup="menu">
          <MoreHorizontal />
        </Button>
      </Dropdown>
      <DialogButton
        isOpen={showEdit}
        onOpenChange={open => !open && handleClose()}
        title={title}
        width={width}
        height={height}
        minWidth={minWidth}
        minHeight={minHeight}
      >
        {children}
      </DialogButton>
      <ConfirmModal
        isOpen={showDelete}
        title={t(labels.delete)}
        body={t(messages.confirmDelete, { target: name })}
        confirmText={t(labels.delete)}
        confirmVariant="destructive"
        dismissText={t(labels.cancel)}
        onConfirm={handleDelete}
        onDismiss={handleClose}
      />
    </>
  );
}
