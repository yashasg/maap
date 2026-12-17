import type { CSSProperties, Key, ReactNode } from 'react';
import styles from './RecordsTable.module.css';

export interface RecordColumn<T> {
  id: string;
  label?: ReactNode;
  ariaLabel?: string;
  render: (row: T, index: number) => ReactNode;
  width?: string;
  align?: 'start' | 'center' | 'end';
}

export interface RecordsTableProps<T> {
  data: T[];
  columns: RecordColumn<T>[];
  getRowId?: (row: T, index: number) => Key;
  displayMode?: 'cards' | 'table';
  style?: CSSProperties;
  className?: string;
  'aria-label'?: string;
}

export function RecordsTable<T>({
  data,
  columns,
  getRowId,
  displayMode = 'table',
  className,
  style,
  ...props
}: RecordsTableProps<T>) {
  const classes = [styles[displayMode], className].filter(Boolean).join(' ');
  if (displayMode === 'cards') {
    return (
      <ul {...props} className={classes} style={style}>
        {data.map((row, index) => (
          <li key={getRowId?.(row, index) ?? index}>
            {columns.map(({ id, label, render }) => (
              <div key={id} className={styles.field}>
                {label && <strong>{label}</strong>}
                <div>{render(row, index)}</div>
              </div>
            ))}
          </li>
        ))}
      </ul>
    );
  }

  return (
    <table
      {...props}
      className={classes}
      style={{
        gridTemplateColumns: columns.map(column => column.width ?? 'minmax(0, 1fr)').join(' '),
        ...style,
      }}
    >
      <thead>
        <tr className={styles.row}>
          {columns.map(({ id, label, ariaLabel, align }) => (
            <th key={id} scope="col" aria-label={ariaLabel} style={align && { textAlign: align }}>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {data.map((row, index) => (
          <tr key={getRowId?.(row, index) ?? index} className={styles.row}>
            {columns.map(({ id, render, align }) => (
              <td key={id} style={align && { textAlign: align }}>
                {render(row, index)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
