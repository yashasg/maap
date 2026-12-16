import { Button, Combobox, Field, Input, Stack, TextArea } from '@grafana/ui';
import { Controller, useForm } from 'react-hook-form';
import { PageLoading } from '@/app/PageLoading';
import { useBoardQuery, useMessages, useNavigation, useUpdateQuery } from '@/components/hooks';
import { LinkSelect } from '@/components/input/LinkSelect';
import { PixelSelect } from '@/components/input/PixelSelect';
import { WebsiteSelect } from '@/components/input/WebsiteSelect';
import {
  BOARD_TYPES,
  type BoardType,
  getBoardEntity,
  getBoardType,
  requiresBoardEntity,
  setBoardEntity,
} from '@/lib/boards';
import type { Board } from '@/lib/types';

export function BoardEditForm({
  boardId,
  teamId,
  onSave,
  onClose,
  clone = false,
}: {
  boardId?: string;
  teamId?: string;
  onSave?: (board: Board) => void | Promise<void>;
  onClose?: () => void;
  clone?: boolean;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();
  const { teamId: navigationTeamId } = useNavigation();
  const {
    data: board,
    isLoading,
    error: loadError,
  } = useBoardQuery(boardId || '', { placeholderData: undefined });
  const resolvedTeamId = clone ? board?.teamId : (teamId ?? navigationTeamId);
  const { mutate, error, isPending, touch, toast } = useUpdateQuery(
    clone ? `/boards/${boardId}/clone` : boardId ? `/boards/${boardId}` : '/boards',
    clone ? undefined : { id: boardId, teamId: resolvedTeamId },
  );
  const {
    register,
    control,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<{ name: string; description: string; type: BoardType; entityId: string }>({
    values: {
      name: clone && board?.name ? `${board.name} copy` : (board?.name ?? ''),
      description: board?.description ?? '',
      type: getBoardType(board, { coerceDashboard: true }),
      entityId: getBoardEntity(board).entityId ?? '',
    },
  });
  const type = watch('type');
  const types = [
    { value: BOARD_TYPES.mixed, label: t(labels.open) },
    { value: BOARD_TYPES.website, label: t(labels.website) },
    { value: BOARD_TYPES.pixel, label: t(labels.pixel) },
    { value: BOARD_TYPES.link, label: t(labels.link) },
  ];
  const entityLabel = types.find(option => option.value === type)?.label;
  const Picker =
    type === BOARD_TYPES.pixel
      ? PixelSelect
      : type === BOARD_TYPES.link
        ? LinkSelect
        : WebsiteSelect;
  const submit = handleSubmit(data => {
    mutate(
      {
        name: data.name,
        description: data.description,
        ...(!clone && { type: data.type }),
        parameters: setBoardEntity(board?.parameters, data.type, data.entityId || undefined),
      },
      {
        onSuccess: async result => {
          toast(t(messages.saved));
          touch('boards');
          touch(`board:${result.id}`);
          await onSave?.(result);
          onClose?.();
        },
      },
    );
  });
  if (boardId && isLoading) return <PageLoading />;
  if (loadError && !board) return <p role="alert">{getErrorMessage(loadError)}</p>;
  return (
    <form onSubmit={submit}>
      {error && <p role="alert">{getErrorMessage(error)}</p>}
      <Field label={t(labels.name)} invalid={!!errors.name} error={errors.name?.message}>
        <Input
          {...register('name', { required: t(labels.required) })}
          autoComplete="off"
          autoFocus={!boardId || clone}
          placeholder={t(labels.untitled)}
        />
      </Field>
      <Field label={t(labels.description)}>
        <TextArea
          {...register('description')}
          placeholder={t(labels.addDescription)}
          style={{ resize: 'vertical' }}
        />
      </Field>
      {boardId ? (
        <Field label={t(labels.boardType)}>
          <Input readOnly value={entityLabel} />
        </Field>
      ) : (
        <Controller
          control={control}
          name="type"
          rules={{ required: t(labels.required) }}
          render={({ field, fieldState }) => (
            <Field
              label={t(labels.boardType)}
              invalid={fieldState.invalid}
              error={fieldState.error?.message}
            >
              <Combobox<BoardType>
                value={field.value}
                options={types}
                inputRef={field.ref}
                onChange={option => {
                  if (!option || option.value === field.value) return;
                  field.onChange(option.value);
                  setValue('entityId', '', { shouldDirty: true });
                }}
              />
            </Field>
          )}
        />
      )}
      {requiresBoardEntity(type) && (
        <Controller
          key={type}
          control={control}
          name="entityId"
          rules={{ required: t(labels.required) }}
          render={({ field, fieldState }) => (
            <Field
              label={entityLabel}
              htmlFor="board-entity"
              invalid={fieldState.invalid}
              error={fieldState.error?.message}
              style={{ maxWidth: 360 }}
            >
              <Picker
                {...field}
                id="board-entity"
                teamId={resolvedTeamId}
                aria-label={entityLabel}
                aria-invalid={fieldState.invalid}
                placeholder={
                  type === BOARD_TYPES.pixel
                    ? t(labels.selectPixel)
                    : type === BOARD_TYPES.link
                      ? t(labels.selectLink)
                      : t(labels.selectWebsite)
                }
              />
            </Field>
          )}
        />
      )}
      <Stack justifyContent="flex-end" gap={1.5}>
        {onClose && (
          <Button variant="secondary" disabled={isPending} onClick={onClose}>
            {t(labels.cancel)}
          </Button>
        )}
        <Button type="submit" disabled={isPending} aria-busy={isPending}>
          {clone ? 'Clone' : t(labels.save)}
        </Button>
      </Stack>
    </form>
  );
}
