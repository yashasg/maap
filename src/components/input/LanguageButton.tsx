import { Button, Dropdown, Menu } from '@grafana/ui';
import { Globe } from 'lucide-react';
import { useLocale, useMessages } from '@/components/hooks';
import { languages } from '@/lib/lang';

export function LanguageButton() {
  const { locale, saveLocale } = useLocale();
  const { t, labels } = useMessages();
  const items = Object.keys(languages).map(key => ({ ...languages[key], value: key }));

  const menu = (
    <Menu ariaLabel={t(labels.language)} size="sm">
      <div
        style={{
          display: 'grid',
          width: 'min(30rem, 90vw)',
          gridTemplateColumns: 'repeat(auto-fit, minmax(10rem, 1fr))',
          maxHeight: 'min(70vh, 600px)',
          overflowY: 'auto',
        }}
      >
        {items.map(({ value, label }) => (
          <Menu.Item
            key={value}
            label={label}
            active={value === locale}
            ariaChecked={value === locale}
            role="menuitemradio"
            onClick={() => saveLocale(value)}
          />
        ))}
      </div>
    </Menu>
  );

  return (
    <Dropdown overlay={menu} placement="bottom-end">
      <Button aria-label={t(labels.language)} fill="text" variant="secondary">
        <Globe size={16} />
      </Button>
    </Dropdown>
  );
}
