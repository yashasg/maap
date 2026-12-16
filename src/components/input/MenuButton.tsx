import { Button, Dropdown, Menu } from '@grafana/ui';
import type { ComponentPropsWithRef, ReactNode } from 'react';
import { IconLabel } from '@/components/common/IconLabel';
import { useMessages } from '@/components/hooks';
import { Ellipsis } from '@/components/icons';

export interface MenuButtonItem {
  id: string;
  label: string;
  icon?: ReactNode;
  onAction?: (id: string) => void;
  disabled?: boolean;
  'data-test'?: string;
}

export type MenuButtonProps = Omit<ComponentPropsWithRef<typeof Button>, 'children'> & {
  items: MenuButtonItem[];
  onAction?: (id: string) => void;
  isDisabled?: boolean;
};

export function MenuButton({
  items,
  onAction,
  isDisabled,
  fill = 'text',
  variant = 'secondary',
  ...buttonProps
}: MenuButtonProps) {
  const { t, labels } = useMessages();
  const label = buttonProps['aria-label'] ?? t(labels.more);

  const menu = () => (
    <Menu ariaLabel={label} size="sm" style={{ display: 'grid', minWidth: 140 }}>
      {items.map(item => (
        <Button
          key={item.id}
          role="menuitem"
          data-role="menuitem"
          data-disabled={item.disabled ? 'true' : undefined}
          disabled={item.disabled}
          data-test={item['data-test']}
          fill="text"
          size="sm"
          variant="secondary"
          onClick={() => {
            item.onAction?.(item.id);
            onAction?.(item.id);
          }}
        >
          <IconLabel icon={item.icon} label={item.label} iconProps={{ 'aria-hidden': true }} />
        </Button>
      ))}
    </Menu>
  );

  return (
    <Dropdown overlay={menu} placement="bottom-start">
      <Button
        {...buttonProps}
        aria-label={label}
        disabled={isDisabled ?? buttonProps.disabled}
        fill={fill}
        variant={variant}
      >
        <Ellipsis size={16} />
      </Button>
    </Dropdown>
  );
}
