import { useSpring, useTransform } from 'motion/react';
import { type ReactNode, useEffect } from 'react';
import { List, type RowComponentProps } from 'react-window';
import { AnimatedDiv } from '@/components/common/AnimatedDiv';
import { Empty } from '@/components/common/Empty';
import { useMessages } from '@/components/hooks';
import { useReducedMotion } from '@/components/hooks/useReducedMotion';
import { formatLongNumber } from '@/lib/format';
import styles from './ListTable.module.css';

const ITEM_SIZE = 30;

export function ListTableSkeleton({
  title,
  metric,
  itemCount = 10,
  showPercentage = true,
}: Pick<ListTableProps, 'title' | 'metric' | 'itemCount' | 'showPercentage'>) {
  return (
    <div className={styles.table} role="status" aria-label="Loading" data-report-skeleton="table">
      <div className={styles.header} aria-hidden>
        {title ? <strong>{title}</strong> : <span data-slot="skeleton" style={{ width: '40%' }} />}
        {metric ? <strong>{metric}</strong> : <span data-slot="skeleton" />}
      </div>
      <div className={styles.rows} aria-hidden>
        {Array.from({ length: itemCount }, (_, index) => (
          <div
            key={index}
            className={styles.row}
            data-percentage={showPercentage}
            style={{ height: ITEM_SIZE }}
          >
            <span data-slot="skeleton" style={{ width: '60%' }} />
            <span data-slot="skeleton" />
            {showPercentage && <span data-slot="skeleton" />}
          </div>
        ))}
      </div>
    </div>
  );
}

interface ListData {
  label: string;
  count: number;
  percent: number;
}

export interface ListTableProps {
  data?: ListData[];
  title?: string;
  metric?: string;
  className?: string;
  renderLabel?: (data: ListData, index: number) => ReactNode;
  renderChange?: (data: ListData, index: number) => ReactNode;
  animate?: boolean;
  virtualize?: boolean;
  showPercentage?: boolean;
  itemCount?: number;
  formatCount?: (n: number) => string;
}

export function ListTable({
  data = [],
  title,
  metric,
  renderLabel,
  renderChange,
  animate = true,
  virtualize = false,
  showPercentage = true,
  itemCount = 10,
  formatCount,
}: ListTableProps) {
  const { t, labels } = useMessages();
  const reducedMotion = useReducedMotion();

  const getRow = (row: ListData, index: number) => {
    const { label, count, percent } = row;

    return (
      <AnimatedRow
        key={`${label}${index}`}
        label={renderLabel ? renderLabel(row, index) : (label ?? t(labels.unknown))}
        value={count}
        percent={percent}
        animate={animate && !virtualize && !reducedMotion}
        showPercentage={showPercentage}
        change={renderChange ? renderChange(row, index) : null}
        formatCount={formatCount}
      />
    );
  };

  const ListTableRow = ({ index, style }: RowComponentProps) => {
    return <div style={style}>{getRow(data[index], index)}</div>;
  };

  return (
    <div className={styles.table}>
      <div className={styles.header}>
        <strong>{title}</strong>
        <strong>{metric}</strong>
      </div>
      <div className={styles.rows}>
        {data?.length === 0 && <Empty />}
        {virtualize && data.length > 0 ? (
          <List
            style={{ width: '100%', height: itemCount * ITEM_SIZE }}
            defaultHeight={itemCount * ITEM_SIZE}
            rowCount={data.length}
            rowHeight={ITEM_SIZE}
            rowComponent={ListTableRow}
            rowProps={{}}
          />
        ) : (
          data.map(getRow)
        )}
      </div>
    </div>
  );
}

const AnimatedRow = ({
  label,
  value = 0,
  percent,
  change,
  animate,
  showPercentage = true,
  formatCount,
}: {
  label: ReactNode;
  value?: number;
  percent: number;
  change: ReactNode;
  animate: boolean;
  showPercentage?: boolean;
  formatCount?: (n: number) => string;
}) => {
  const y = !Number.isNaN(value) ? value : 0;
  const ySpring = useSpring(y, { stiffness: 170, damping: 26 });
  const widthSpring = useSpring(percent, { stiffness: 170, damping: 26 });
  const yText = useTransform(ySpring, n => (formatCount ? formatCount(n) : formatLongNumber(n)));
  const widthText = useTransform(widthSpring, n => `${n?.toFixed?.(0)}%`);

  useEffect(() => {
    if (animate) {
      ySpring.set(y);
      widthSpring.set(percent);
    } else {
      ySpring.jump(y);
      widthSpring.jump(percent);
    }
  }, [y, percent, animate, ySpring, widthSpring]);

  return (
    <div className={styles.row} data-percentage={showPercentage} style={{ height: ITEM_SIZE }}>
      <div className={styles.label}>{label}</div>
      <div className={styles.count}>
        {change}
        <AnimatedDiv style={{ fontWeight: 'bold' }} title={String(value)}>
          {animate ? yText : formatCount ? formatCount(y) : formatLongNumber(y)}
        </AnimatedDiv>
      </div>
      {showPercentage && (
        <AnimatedDiv className={styles.percent}>
          {animate ? widthText : `${percent?.toFixed?.(0)}%`}
        </AnimatedDiv>
      )}
    </div>
  );
};
