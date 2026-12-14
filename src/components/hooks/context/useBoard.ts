import { createContext, useContext } from 'react';
import type { BoardContextValue } from '@/app/(main)/boards/BoardProvider';

export const BoardContext = createContext<BoardContextValue>(null);

export function useBoard(): BoardContextValue {
  return useContext(BoardContext);
}
