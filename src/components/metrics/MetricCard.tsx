import { Tooltip } from '@grafana/ui';
import { useSpring, useTransform } from 'motion/react';
import { type KeyboardEvent, type ReactNode, useEffect } from 'react';
import { AnimatedDiv } from '@/components/common/AnimatedDiv';
import { useReducedMotion } from '@/components/hooks/useReducedMotion';
import { Info } from '@/components/icons';
import { ChangeLabel } from '@/components/metrics/ChangeLabel';
import { useMetricsBarJoined } from '@/components/metrics/MetricsBar';
import { formatNumber } from '@/lib/format';
import styles from './MetricCard.module.css';

export interface MetricCardProps {
  value: number;
  previousValue?: number;
  change?: number;
  label?: string;
  tooltip?: ReactNode;
  reverseColors?: boolean;
  formatValue?: (n: any) => string;
  showLabel?: boolean;
  showChange?: boolean;
  /** Draw the card's own border and background. Defaults to off inside a joined `MetricsBar`, which provides them. */
  bordered?: boolean;
  /** Content shown under the value, such as a rating badge. */
  footer?: ReactNode;
  /** Makes the card selectable, e.g. to choose which metric a chart shows. */
  onClick?: () => void;
  selected?: boolean;
}

export const MetricCard = ({
  value = 0,
  change = 0,
  label,
  tooltip,
  reverseColors = false,
  formatValue = formatNumber,
  showLabel = true,
  showChange = false,
  bordered: borderedProp,
  footer,
  onClick,
  selected = false,
}: MetricCardProps) => {
  const joined = useMetricsBarJoined();
  const bordered = borderedProp ?? !joined;
  const reducedMotion = useReducedMotion();
  const diff = value - change;
  const pct = diff !== 0 ? ((value - diff) / diff) * 100 : value !== 0 ? 100 : 0;
  const x = Number(value) || 0;
  const p = Number(pct) || 0;
  const xSpring = useSpring(x, { stiffness: 170, damping: 26 });
  const pctSpring = useSpring(p, { stiffness: 170, damping: 26 });
  const valueText = useTransform(xSpring, n => formatValue(n));
  const pctText = useTransform(pctSpring, n => `${Math.abs(~~n)}%`);

  useEffect(() => {
    if (reducedMotion) xSpring.jump(x);
    else xSpring.set(x);
  }, [x, xSpring, reducedMotion]);

  useEffect(() => {
    if (reducedMotion) pctSpring.jump(p);
    else pctSpring.set(p);
  }, [p, pctSpring, reducedMotion]);

  const handleKeyDown = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onClick?.();
    }
  };

  return (
    <div
      className={[
        styles.card,
        onClick && styles.clickable,
        bordered && styles.bordered,
        onClick && selected && styles.selected,
      ]
        .filter(Boolean)
        .join(' ')}
      role={onClick ? 'button' : undefined}
      tabIndex={onClick ? 0 : undefined}
      aria-pressed={onClick ? selected : undefined}
      onClick={onClick}
      onKeyDown={onClick ? handleKeyDown : undefined}
    >
      {showLabel && (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <strong style={{ whiteSpace: 'nowrap' }}>{label}</strong>
          {tooltip && (
            <Tooltip placement="top" content={<div>{tooltip}</div>}>
              <span
                className={styles.tooltip}
                aria-label={label}
                tabIndex={onClick ? undefined : 0}
              >
                <Info size={16} />
              </span>
            </Tooltip>
          )}
        </div>
      )}
      <AnimatedDiv title={value?.toString()} className={styles.value}>
        {reducedMotion ? formatValue(x) : valueText}
      </AnimatedDiv>
      {showChange && (
        <ChangeLabel value={change} title={formatValue(change)} reverseColors={reverseColors}>
          <AnimatedDiv>{reducedMotion ? `${Math.abs(~~p)}%` : pctText}</AnimatedDiv>
        </ChangeLabel>
      )}
      {footer}
    </div>
  );
};
