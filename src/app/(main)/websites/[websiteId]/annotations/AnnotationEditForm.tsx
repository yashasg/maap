import { Button, Field, Input, Stack, Text, TextArea } from '@grafana/ui';
import { format, parseISO, startOfDay } from 'date-fns';
import { useForm } from 'react-hook-form';

import { useMessages, useTimezone, useUpdateQuery } from '@/components/hooks';

export interface Annotation {
  id: string;
  websiteId: string;
  date: string;
  allDay: boolean;
  note: string;
}

export function AnnotationEditForm({
  annotation,
  websiteId,
  onSave,
  onClose,
}: {
  annotation?: Annotation;
  websiteId: string;
  onSave?: () => void;
  onClose?: () => void;
}) {
  const { t, labels, messages, getErrorMessage } = useMessages();

  const { toUtc, fromUtc } = useTimezone();

  const {
    register,
    handleSubmit,
    watch,
    formState: { errors },
  } = useForm({
    defaultValues: {
      date: format(annotation ? fromUtc(new Date(annotation.date)) : new Date(), 'yyyy-MM-dd'),
      note: annotation?.note ?? '',
    },
  });
  const noteLength = watch('note').length;
  const { mutate, error, isPending, touch, toast } = useUpdateQuery(
    `/websites/${websiteId}/annotations${annotation ? `/${annotation.id}` : ''}`,
  );

  const submit = handleSubmit(({ date, note }) => {
    mutate(
      {
        date: toUtc(startOfDay(parseISO(date))).toISOString(),
        allDay: true,
        note,
      },
      {
        onSuccess: async () => {
          toast(t(messages.saved));
          touch('annotations');
          onSave?.();
          onClose?.();
        },
      },
    );
  });
  return (
    <form onSubmit={submit}>
      <Stack direction="column" gap={1.5}>
        {error && <div role="alert">{getErrorMessage(error)}</div>}
        <Field
          noMargin
          label={t(labels.date)}
          style={{ maxWidth: 280 }}
          invalid={!!errors.date}
          error={errors.date?.message}
        >
          <Input type="date" {...register('date', { required: t(labels.required) })} />
        </Field>
        <Stack direction="column" gap={0.5}>
          <Field
            label={t(labels.note)}
            noMargin
            invalid={!!errors.note}
            error={errors.note?.message}
          >
            <TextArea
              autoFocus
              style={{ minHeight: 128 }}
              {...register('note', {
                required: t(labels.required),
                maxLength: { value: 500, message: t(messages.maxLength, { n: '500' }) },
              })}
            />
          </Field>
          <Text
            variant="bodySmall"
            color={noteLength > 500 ? 'error' : 'secondary'}
            textAlignment="right"
          >
            {noteLength} / 500
          </Text>
        </Stack>
        <Stack justifyContent="flex-end" gap={1.5}>
          <Button variant="secondary" disabled={isPending} onClick={onClose}>
            {t(labels.cancel)}
          </Button>
          <Button type="submit" data-test="button-submit" disabled={isPending}>
            {t(labels.save)}
          </Button>
        </Stack>
      </Stack>
    </form>
  );
}
