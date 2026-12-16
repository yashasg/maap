import { Box, Button, Text } from '@grafana/ui';
import type { ReactNode } from 'react';
import { AlertTriangle } from '@/components/icons';
import styles from './Lifecycle.module.css';

export type CountPoint = { key: string; label: string; count: number };
export type SeriesProps = { title: string; subtitle?: string; points: CountPoint[] };
const number = new Intl.NumberFormat();

export function ReportSection({ title, children }: { title: string; children: ReactNode }) {
  const id = title.replaceAll(' ', '-').toLowerCase();
  return (
    <section aria-labelledby={id}>
      <h2 id={id} className={styles.sectionTitle}>
        {title}
      </h2>
      {children}
    </section>
  );
}

export function CardGrid({ children }: { children: ReactNode }) {
  return <div className={styles.grid}>{children}</div>;
}

export function CountSeriesCard({
  title,
  subtitle,
  points,
  missingMessage,
  peakLabel = '',
}: SeriesProps & { missingMessage: string; peakLabel?: string }) {
  const peak = Math.max(0, ...points.map(point => point.count));
  return (
    <article className={styles.card}>
      <header className={styles.cardHeader}>
        <div>
          <Text element="h2" variant="h6">
            {title}
          </Text>
          {subtitle && (
            <Text variant="bodySmall" color="secondary">
              {subtitle}
            </Text>
          )}
        </div>
        <div className={styles.cardValue}>
          {peakLabel}
          {number.format(peak)}
        </div>
      </header>
      {points.length ? (
        <div className={styles.bars} role="img" aria-label={`${title} chart`}>
          {points.map(point => (
            <div className={styles.barColumn} key={point.key}>
              <div
                className={styles.bar}
                style={{ height: `${peak ? Math.max(4, (point.count / peak) * 100) : 4}%` }}
                title={`${point.label}: ${number.format(point.count)}`}
              />
              <span title={point.label}>{point.label}</span>
            </div>
          ))}
        </div>
      ) : (
        <div className={styles.cardEmpty}>{missingMessage}</div>
      )}
    </article>
  );
}

export function StateCard({ title, body }: { title: string; body: string }) {
  return (
    <Box
      display="flex"
      direction="column"
      gap={1}
      alignItems="center"
      justifyContent="center"
      minHeight="280px"
      borderStyle="solid"
      borderColor="weak"
      borderRadius="lg"
      padding={3}
    >
      <Text element="h2" variant="h5">
        {title}
      </Text>
      <Text color="secondary" textAlignment="center">
        {body}
      </Text>
    </Box>
  );
}

export function ErrorState({ report, onRetry }: { report: string; onRetry: () => void }) {
  return (
    <Box
      display="flex"
      direction="column"
      gap={1.5}
      alignItems="center"
      justifyContent="center"
      minHeight="300px"
      borderStyle="solid"
      borderColor="weak"
      borderRadius="lg"
      padding={3}
    >
      <AlertTriangle size={24} aria-hidden />
      <Text element="h2" variant="h5">
        {report} could not be loaded
      </Text>
      <Text color="secondary">Check the connection and try this range again.</Text>
      <Button icon="sync" onClick={onRetry}>
        Try again
      </Button>
    </Box>
  );
}

export function LoadingState({ label }: { label: string }) {
  return (
    <div className={styles.loading} aria-label={label}>
      {Array.from({ length: 4 }, (_, index) => (
        <div className={styles.loadingCard} key={index} />
      ))}
    </div>
  );
}
