'use client';
import { PixelShareForm } from '@/app/(main)/pixels/[pixelId]/PixelShareForm';
import { PixelEditForm } from '@/app/(main)/pixels/PixelEditForm';
import { PixelProvider } from '@/app/(main)/pixels/PixelProvider';
import { IconLabel } from '@/components/common/IconLabel';
import Link from '@/components/common/Link';
import { PageHeader } from '@/components/common/PageHeader';
import { Panel } from '@/components/common/Panel';
import { useMessages, useNavigation, usePixel } from '@/components/hooks';
import { ArrowLeft, Grid2x2 } from '@/components/icons';

export function PixelEditPage({ pixelId }: { pixelId: string }) {
  return (
    <PixelProvider pixelId={pixelId}>
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          width: '100%',
          maxWidth: 800,
          margin: '8px auto',
        }}
      >
        <PixelEditHeader />
        <div style={{ display: 'flex', flexDirection: 'column', gap: 24 }}>
          <Panel>
            <PixelEditForm pixelId={pixelId} />
          </Panel>
          <Panel>
            <PixelShareForm pixelId={pixelId} />
          </Panel>
        </div>
      </div>
    </PixelProvider>
  );
}

function PixelEditHeader() {
  const pixel = usePixel();
  const { t, labels } = useMessages();
  const { renderUrl } = useNavigation();

  return (
    <>
      <div style={{ display: 'flex', flexDirection: 'column', marginTop: 24 }}>
        <Link href={renderUrl(`/pixels/${pixel.id}`)}>
          <IconLabel icon={<ArrowLeft />} label={t(labels.pixel)} />
        </Link>
      </div>
      <PageHeader title={pixel.name} icon={<Grid2x2 />} />
    </>
  );
}
