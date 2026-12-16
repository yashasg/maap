import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { ActionSelect } from './ActionSelect';

test('keeps form props and returns the selected action ID', async () => {
  const onBlur = vi.fn();
  const onChange = vi.fn();
  const ref = vi.fn();
  const { container, user } = render(
    <ActionSelect
      id="action-type"
      name="parameters.type"
      value="path"
      aria-describedby="action-help"
      onBlur={onBlur}
      onChange={onChange}
      ref={ref}
    />,
  );

  const input = screen.getByRole('combobox');
  expect(input).toHaveAttribute('id', 'action-type');
  expect(input).toHaveAttribute('aria-describedby', 'action-help');
  expect(container.querySelector('select[name="parameters.type"]')).toHaveValue('path');
  expect(ref).toHaveBeenCalled();

  await user.selectOptions(input, 'event');
  expect(onChange).toHaveBeenCalledWith('event');

  await user.tab();
  expect(onBlur).toHaveBeenCalled();
});
