import { useTheme2 } from '@grafana/ui';
import type { CSSProperties, Key, ReactNode } from 'react';

export interface RecordColumn<T> {
  id: string;
  label?: ReactNode;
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
  style,
  ...props
}: RecordsTableProps<T>) {
  const theme = useTheme2();
  const border = `1px solid ${theme.colors.border.weak}`;
  const padding = theme.spacing(1, 1.5);
  if (displayMode === 'cards') {
    return (
      <ul
        {...props}
        style={{
          display: 'grid',
          gridTemplateColumns: 'minmax(0, 1fr)',
          gap: theme.spacing(2),
          listStyle: 'none',
          margin: 0,
          padding: 0,
          ...style,
        }}
      >
        {data.map((row, index) => (
          <li
            key={getRowId?.(row, index) ?? index}
            style={{
              border,
              borderRadius: theme.shape.radius.default,
              background: theme.colors.background.primary,
              overflowWrap: 'anywhere',
            }}
          >
            {columns.map(column => (
              <div
                key={column.id}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  justifyContent: column.label ? 'space-between' : 'flex-end',
                  gap: theme.spacing(1),
                  padding,
                }}
              >
                {column.label && <strong>{column.label}</strong>}
                <div style={{ minWidth: 0, maxWidth: '100%' }}>{column.render(row, index)}</div>
              </div>
            ))}
          </li>
        ))}
      </ul>
    );
  }

  const tracks: CSSProperties = {
    display: 'grid',
    gridTemplateColumns: 'subgrid',
    gridColumn: '1 / -1',
  };
  const rowStyle: CSSProperties = { ...tracks, alignItems: 'center', borderBottom: border };
  return (
    <table
      {...props}
      style={{
        display: 'grid',
        width: '100%',
        gridTemplateColumns: columns.map(column => column.width ?? 'minmax(0, 1fr)').join(' '),
        ...style,
      }}
    >
      <thead style={tracks}>
        <tr style={rowStyle}>
          {columns.map(({ id, label, align = 'start' }) => (
            <th key={id} scope="col" style={{ textAlign: align, padding, minWidth: 0 }}>
              {label}
            </th>
          ))}
        </tr>
      </thead>
      <tbody style={tracks}>
        {data.map((row, index) => (
          <tr key={getRowId?.(row, index) ?? index} style={rowStyle}>
            {columns.map(({ id, render, align = 'start' }) => (
              <td
                key={id}
                style={{ textAlign: align, padding, minWidth: 0, overflowWrap: 'anywhere' }}
              >
                {render(row, index)}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  );
}
