import type { Board } from '@/lib/types';
import { BoardEditForm } from './BoardEditForm';

export function BoardCloneForm(props: {
  boardId: string;
  onSave?: (board: Board) => void | Promise<void>;
  onClose?: () => void;
}) {
  return <BoardEditForm {...props} clone />;
}
