import { Combobox, Field } from '@grafana/ui';
import { useMessages } from '@/components/hooks/useMessages';
import { ROLES } from '@/lib/constants';

export function RoleField({
  team = false,
  value,
  onChange,
  error,
  inputRef,
}: {
  team?: boolean;
  value?: string;
  onChange: (value: string) => void;
  error?: string;
  inputRef: React.Ref<HTMLInputElement>;
}) {
  const { t, labels } = useMessages();
  const options = team
    ? [
        { value: ROLES.teamManager, label: t(labels.manager) },
        { value: ROLES.teamMember, label: t(labels.member) },
        { value: ROLES.teamViewOnly, label: t(labels.viewOnly) },
      ]
    : [
        { value: ROLES.viewOnly, label: t(labels.viewOnly) },
        { value: ROLES.user, label: t(labels.user) },
        { value: ROLES.admin, label: t(labels.admin) },
      ];
  return (
    <Field label={t(labels.role)} invalid={!!error} error={error}>
      <Combobox
        value={value || null}
        inputRef={inputRef}
        options={options}
        aria-label={t(labels.role)}
        placeholder={t(labels.selectRole)}
        renderOption={option => (
          <span
            data-test={`dropdown-item-${option.value === ROLES.viewOnly ? 'viewOnly' : option.value}`}
          >
            {option.label}
          </span>
        )}
        onChange={option => option && onChange(option.value)}
      />
    </Field>
  );
}
