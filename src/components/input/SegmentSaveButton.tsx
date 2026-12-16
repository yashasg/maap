import { SegmentEditForm } from '@/app/(main)/websites/[websiteId]/segments/SegmentEditForm';
import { useMessages } from '@/components/hooks';
import { Plus } from '@/components/icons';
import { DialogButton } from './DialogButton';

export function SegmentSaveButton({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();

  return (
    <DialogButton
      variant="primary"
      icon={<Plus />}
      label={t(labels.segment)}
      title={t(labels.segment)}
      width="800px"
    >
      {({ close }) => <SegmentEditForm websiteId={websiteId} onClose={close} />}
    </DialogButton>
  );
}
