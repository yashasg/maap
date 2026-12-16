'use client';
import { LinkShareForm } from '@/app/(main)/links/[linkId]/LinkShareForm';
import { LinkEditForm } from '@/app/(main)/links/LinkEditForm';
import { LinkProvider } from '@/app/(main)/links/LinkProvider';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { useLink, useMessages, useNavigation } from '@/components/hooks';
import { ArrowLeft, Link as LinkIcon } from '@/components/icons';

export function LinkEditPage({ linkId }: { linkId: string }) {
  return (
    <LinkProvider linkId={linkId}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          maxWidth: 800,
          margin: '8px auto',
        }}
      >
        <LinkEditHeader />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <Panel>
            <LinkEditForm linkId={linkId} />
          </Panel>
          <Panel>
            <LinkShareForm linkId={linkId} />
          </Panel>
        </div>
      </div>
    </LinkProvider>
  );
}

function LinkEditHeader() {
  const link = useLink();
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 24 }}>
        <Link href={renderUrl(`/links/${link.id}`)}>
          <IconLabel icon={<ArrowLeft />} label={t(labels.link)} />
        </Link>
      </div>
      <PageHeader title={link.name} description={link.url} icon={<LinkIcon />} />
    </>
  );
}
