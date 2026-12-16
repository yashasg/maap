import { expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { FilterButtons } from './FilterButtons';

test('emits the selected item id', async () => {
  const onChange = vi.fn();
  const { user } = render(
    <FilterButtons
      items={[
        { id: 'release', label: 'Release' },
        { id: 'test', label: 'Test' },
      ]}
      value="release"
      onChange={onChange}
    />,
  );

  await user.click(screen.getByRole('radio', { name: 'Test' }));

  expect(onChange).toHaveBeenCalledWith('test');
});
