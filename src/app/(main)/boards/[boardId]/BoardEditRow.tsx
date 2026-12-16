import { Button } from '@grafana/ui';
import { produce } from 'immer';
import { Fragment } from 'react';
import {
  Group,
  type GroupImperativeHandle,
  Panel as ResizablePanel,
  Separator,
} from 'react-resizable-panels';
import { v4 as uuid } from 'uuid';
import { useBoard } from '@/components/hooks';
import { ChevronDown, ChevronUp, GripVertical, Minus, Plus } from '@/components/icons';
import type { BoardColumn as BoardColumnType, BoardComponentConfig } from '@/lib/types';
import styles from './BoardEdit.module.css';
import { BoardEditColumn } from './BoardEditColumn';
import { MAX_COLUMNS, MIN_COLUMN_WIDTH } from './boardConstants';

export function BoardEditRow({
  rowId,
  rowIndex,
  rowCount,
  columns,
  canEdit,
  onRemove,
  onMoveUp,
  onMoveDown,
  onRegisterRef,
}: {
  rowId: string;
  rowIndex: number;
  rowCount: number;
  columns: BoardColumnType[];
  canEdit: boolean;
  onRemove: (id: string) => void;
  onMoveUp: (id: string) => void;
  onMoveDown: (id: string) => void;
  onRegisterRef: (rowId: string, ref: GroupImperativeHandle | null) => void;
}) {
  const { board, updateBoard } = useBoard();
  const moveUpDisabled = rowIndex === 0;
  const addColumnDisabled = columns.length >= MAX_COLUMNS;
  const moveDownDisabled = rowIndex === rowCount - 1;

  const handleGroupRef = (ref: GroupImperativeHandle | null) => {
    onRegisterRef(rowId, ref);
  };

  const handleAddColumn = () => {
    updateBoard({
      parameters: produce(board.parameters, draft => {
        const rowIndex = draft.rows.findIndex(row => row.id === rowId);
        const row = draft.rows[rowIndex];

        if (!row) {
          draft.rows[rowIndex] = { id: uuid(), columns: [] };
        }
        row.columns.push({ id: uuid(), component: null });
      }),
    });
  };

  const handleRemoveColumn = (columnId: string) => {
    updateBoard({
      parameters: produce(board.parameters, draft => {
        const row = draft.rows.find(row => row.id === rowId);
        if (row) {
          row.columns = row.columns.filter(col => col.id !== columnId);
        }
      }),
    });
  };

  const handleSetComponent = (columnId: string, config: BoardComponentConfig | null) => {
    updateBoard({
      parameters: produce(board.parameters, draft => {
        const row = draft.rows.find(row => row.id === rowId);
        if (row) {
          const col = row.columns.find(col => col.id === columnId);
          if (col) {
            col.component = config;
          }
        }
      }),
    });
  };

  return (
    <div className={styles.row}>
      <Group groupRef={handleGroupRef}>
        {columns?.map((column, index) => (
          <Fragment key={`${column.id}:${column.size ?? 'auto'}`}>
            <ResizablePanel
              id={column.id}
              minSize={MIN_COLUMN_WIDTH}
              defaultSize={column.size != null ? `${column.size}%` : undefined}
            >
              <BoardEditColumn
                {...column}
                canEdit={canEdit}
                onRemove={handleRemoveColumn}
                onSetComponent={handleSetComponent}
                canRemove={columns.length > 1}
              />
            </ResizablePanel>
            {index < columns.length - 1 && (
              <Separator
                style={{
                  width: '12px',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  border: 'none',
                  boxShadow: 'none',
                  background: 'transparent',
                }}
              >
                <GripVertical size={16} aria-hidden />
              </Separator>
            )}
          </Fragment>
        ))}
      </Group>
      {canEdit && (
        <div className={styles.rowActions}>
          <Button
            size="sm"
            fill="outline"
            aria-label="Move row up"
            tooltip="Move row up"
            disabled={moveUpDisabled}
            onClick={() => onMoveUp(rowId)}
          >
            <ChevronUp size={16} aria-hidden />
          </Button>
          <Button
            size="sm"
            fill="outline"
            aria-label="Add column"
            tooltip="Add column"
            disabled={addColumnDisabled}
            onClick={handleAddColumn}
          >
            <Plus size={16} aria-hidden />
          </Button>
          <Button
            size="sm"
            fill="outline"
            aria-label="Remove row"
            tooltip="Remove row"
            onClick={() => onRemove(rowId)}
          >
            <Minus size={16} aria-hidden />
          </Button>
          <Button
            size="sm"
            fill="outline"
            aria-label="Move row down"
            tooltip="Move row down"
            disabled={moveDownDisabled}
            onClick={() => onMoveDown(rowId)}
          >
            <ChevronDown size={16} aria-hidden />
          </Button>
        </div>
      )}
    </div>
  );
}
