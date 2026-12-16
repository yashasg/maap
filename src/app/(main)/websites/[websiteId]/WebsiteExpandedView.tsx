import { Box, useTheme2 } from '@grafana/ui';
import { WebsiteExpandedMenu } from '@/app/(main)/websites/[websiteId]/WebsiteExpandedMenu';
import { OverlayScrollArea } from '@/components/common/OverlayScrollArea';
import { useMessages, useNavigation } from '@/components/hooks';
import { MobileMenuButton } from '@/components/input/MobileMenuButton';
import { MetricsExpandedTable } from '@/components/metrics/MetricsExpandedTable';

export function WebsiteExpandedView({
  websiteId,
  excludedIds = [],
  onClose,
}: {
  websiteId: string;
  excludedIds?: string[];
  onClose?: () => void;
}) {
  const { t, labels } = useMessages();
  const theme = useTheme2();
  const {
    query: { view },
  } = useNavigation();
  const title = view === 'fullPath' ? t(labels.url) : t(labels[view]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        gap: 12,
        height: '100%',
        overflow: 'hidden',
      }}
    >
      <Box id="expanded-mobile-menu-button" display={{ xs: 'flex', md: 'none' }}>
        <MobileMenuButton>
          {({ close }) => {
            return (
              <Box padding={1.5}>
                <WebsiteExpandedMenu excludedIds={excludedIds} onItemClick={close} />
              </Box>
            );
          }}
        </MobileMenuButton>
      </Box>
      <div style={{ display: 'flex', gap: 24, overflow: 'hidden', flex: 1 }}>
        <Box
          id="metrics-expanded-menu"
          display={{ xs: 'none', md: 'block' }}
          width="240px"
          shrink={0}
          minHeight={0}
        >
          <OverlayScrollArea
            style={{
              height: '100%',
              paddingInlineEnd: 12,
              borderInlineEnd: `1px solid ${theme.colors.border.weak}`,
            }}
          >
            <WebsiteExpandedMenu excludedIds={excludedIds} />
          </OverlayScrollArea>
        </Box>
        <div
          id="metrics-expanded-table"
          style={{ display: 'flex', flexDirection: 'column', flex: 1, overflow: 'hidden' }}
        >
          <MetricsExpandedTable title={title} type={view} websiteId={websiteId} onClose={onClose} />
        </div>
      </div>
    </div>
  );
}
