import { afterEach, expect, test, vi } from 'vitest';
import { render, screen } from '@/test/render';
import { DownloadButton } from './DownloadButton';

const createObjectURLDescriptor = Object.getOwnPropertyDescriptor(URL, 'createObjectURL');
const revokeObjectURLDescriptor = Object.getOwnPropertyDescriptor(URL, 'revokeObjectURL');

afterEach(() => {
  vi.restoreAllMocks();
  restoreUrlMethod('createObjectURL', createObjectURLDescriptor);
  restoreUrlMethod('revokeObjectURL', revokeObjectURLDescriptor);
});

test('downloads CSV data with the requested filename', async () => {
  const createObjectURL = vi.fn(() => 'blob:csv');
  const revokeObjectURL = vi.fn();
  Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: createObjectURL });
  Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: revokeObjectURL });
  const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => undefined);
  const { user } = render(<DownloadButton filename="report" data={[{ name: 'Maap' }]} />);

  await user.click(screen.getByRole('button', { name: 'Download' }));

  expect(createObjectURL).toHaveBeenCalledWith(expect.any(Blob));
  expect(click).toHaveBeenCalledOnce();
  expect(click.mock.instances[0]).toMatchObject({ download: 'report.csv' });
  expect(revokeObjectURL).toHaveBeenCalledWith('blob:csv');
});

test('disables downloads when no rows are available', () => {
  render(<DownloadButton data={[]} />);

  expect(screen.getByRole('button', { name: 'Download' })).toHaveAttribute('aria-disabled', 'true');
});

function restoreUrlMethod(
  name: 'createObjectURL' | 'revokeObjectURL',
  descriptor?: PropertyDescriptor,
) {
  if (descriptor) {
    Object.defineProperty(URL, name, descriptor);
  } else {
    Reflect.deleteProperty(URL, name);
  }
}
