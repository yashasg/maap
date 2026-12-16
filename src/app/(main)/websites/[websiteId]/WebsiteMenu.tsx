import { useMessages, useNavigation } from '@/components/hooks';
import { Edit, Share } from '@/components/icons';
import { MenuButton } from '@/components/input/MenuButton';

export function WebsiteMenu({ websiteId }: { websiteId: string }) {
  const { t, labels } = useMessages();
  const { router, updateParams, renderUrl } = useNavigation();

  const menuItems = [
    { id: 'share', label: t(labels.share), icon: <Share size={16} /> },
    { id: 'edit', label: t(labels.edit), icon: <Edit size={16} /> },
  ];

  const handleAction = (id: string) => {
    if (id === 'compare') {
      router.push(updateParams({ compare: 'prev' }));
    } else if (id === 'edit') {
      router.push(renderUrl(`/websites/${websiteId}`));
    }
  };

  return <MenuButton items={menuItems} onAction={handleAction} />;
}
