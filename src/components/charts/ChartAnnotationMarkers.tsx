import { Button, Tooltip, useTheme2 } from '@grafana/ui';
import { isSameDay } from 'date-fns';
import { useMemo } from 'react';
import { IconLabel } from '@/components/common/IconLabel';
import { useLocale, useMessages } from '@/components/hooks';
import { Maximize } from '@/components/icons';
import { getThemeColors } from '@/lib/colors';
import { formatDate } from '@/lib/date';
import styles from './ChartAnnotationMarkers.module.css';

const MAX_TOOLTIP_ANNOTATIONS = 3;

export interface ChartAnnotation {
  id: string;
  date: Date;
  markerDate?: Date;
  label: string;
  allDay?: boolean;
  isClickable?: boolean;
  isGroupClickable?: boolean;
}

export interface AnnotationMarker {
  annotations: ChartAnnotation[];
  x: number;
  y: number;
}

export function formatAnnotationDate(annotation: ChartAnnotation, locale: string) {
  return formatDate(annotation.date, annotation.allDay === false ? 'PP p' : 'PP', locale);
}

export function ChartAnnotationMarkers({
  markers,
  onClick,
  onMoreClick,
}: {
  markers: AnnotationMarker[];
  onClick?: (annotations: ChartAnnotation[]) => void;
  onMoreClick?: (annotations: ChartAnnotation[]) => void;
}) {
  const theme = useTheme2();
  const { locale } = useLocale();
  const { t, labels } = useMessages();
  const { colors } = useMemo(() => getThemeColors(theme.colors.mode), [theme.colors.mode]);

  return (
    <>
      {markers.map(({ annotations, x, y }) => {
        const [first] = annotations;
        const hasOneDate = annotations.every(annotation => isSameDay(annotation.date, first.date));
        const isClickable =
          !!onClick &&
          (hasOneDate
            ? first.isClickable !== false
            : annotations.every(annotation => annotation.isGroupClickable === true));
        const visibleAnnotations = annotations.slice(0, MAX_TOOLTIP_ANNOTATIONS);

        return (
          <Tooltip
            key={first.id}
            placement="top"
            interactive={!!onMoreClick}
            content={
              <div
                className={styles.note}
                style={{ display: 'grid', gap: '0.5rem', padding: '0.25rem' }}
              >
                {visibleAnnotations.map(annotation => (
                  <div
                    key={annotation.id}
                    style={{
                      display: 'grid',
                      gap: '0.25rem',
                      fontSize: '0.75rem',
                      lineHeight: 1.4,
                    }}
                  >
                    <strong>{formatAnnotationDate(annotation, locale)}</strong>
                    <span className={annotations.length === 1 ? styles.noteFull : styles.noteText}>
                      {annotation.label}
                    </span>
                  </div>
                ))}
                {onMoreClick && (
                  <Button
                    variant="secondary"
                    fill="text"
                    size="sm"
                    className={styles.moreButton}
                    onClick={() => onMoreClick(annotations)}
                  >
                    <IconLabel icon={<Maximize />}>{t(labels.view)}</IconLabel>
                  </Button>
                )}
              </div>
            }
          >
            <button
              type="button"
              className={styles.marker}
              style={{
                left: x,
                top: y,
                cursor: isClickable ? 'pointer' : 'default',
                backgroundColor: colors.chart.views.hoverBorderColor,
              }}
              aria-label={annotations.map(({ label }) => label).join(', ')}
              onClick={isClickable ? () => onClick?.(annotations) : undefined}
            >
              {annotations.length > 1 && <span className={styles.count}>{annotations.length}</span>}
            </button>
          </Tooltip>
        );
      })}
    </>
  );
}
