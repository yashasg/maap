import type { ReactNode } from 'react';
import { CopyButton } from '@/components/common/CopyButton';
import { useConfig, useMessages, useMobile } from '@/components/hooks';
import { ExternalLink } from '@/components/icons';

const desktopGridTemplateColumns = 'minmax(180px, 1fr) minmax(0, 2fr) auto';
const rowBorder = '1px solid var(--gf-border-weak)';

export interface ShareRow {
  id: string;
  name: string;
  slug: string;
}

export function SharedSharesTable({
  data = [],
  renderActions,
}: {
  data?: ShareRow[];
  renderActions: (row: ShareRow) => ReactNode;
}) {
  const { t, labels } = useMessages();
  const { cloudMode } = useConfig();
  const { isMobile } = useMobile();

  const getUrl = (slug: string) => {
    if (cloudMode) {
      return `${process.env.cloudUrl}/share/${slug}`;
    }

    const origin = typeof window !== 'undefined' ? window.location.origin : '';

    return `${origin}${process.env.basePath || ''}/share/${slug}`;
  };

  return (
    <div style={{ width: '100%' }}>
      {!isMobile && (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: desktopGridTemplateColumns,
            gap: '16px',
            alignItems: 'center',
            padding: '0 0 12px',
            borderBottom: rowBorder,
          }}
        >
          <strong>{t(labels.name)}</strong>
          <strong>{t(labels.shareUrl)}</strong>
          <div />
        </div>
      )}
      <div>
        {data.map(row => {
          const url = getUrl(row.slug);

          if (isMobile) {
            return (
              <div
                key={row.id}
                style={{
                  padding: '12px 0',
                  borderBottom: rowBorder,
                }}
              >
                <strong>{row.name}</strong>
                <div style={{ marginTop: '8px' }}>
                  <ShareUrlCell url={url} value={row.slug} />
                </div>
                <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
                  {renderActions(row)}
                </div>
              </div>
            );
          }

          return (
            <div
              key={row.id}
              style={{
                display: 'grid',
                gridTemplateColumns: desktopGridTemplateColumns,
                gap: '16px',
                alignItems: 'center',
                minHeight: '56px',
                padding: '12px 0',
                borderBottom: rowBorder,
              }}
            >
              <span>{row.name}</span>
              <ShareUrlCell url={url} value={url} />
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                {renderActions(row)}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ShareUrlCell({ url, value }: { url: string; value: string }) {
  return (
    <div style={{ display: 'flex', alignItems: 'center', gap: 4, minWidth: 0, width: '100%' }}>
      <a
        title={url}
        style={{
          minWidth: 0,
          flex: 1,
          overflowWrap: 'anywhere',
          marginInlineEnd: 8,
          color: 'var(--gf-text-link)',
          textDecoration: 'underline',
          textUnderlineOffset: 4,
        }}
        href={url}
        target="_blank"
        rel="noreferrer"
      >
        {value}
      </a>
      <ExternalLink size={16} style={{ flexShrink: 0, color: 'var(--gf-text-secondary)' }} />
      <CopyButton value={url} label="Copy URL" />
    </div>
  );
}
