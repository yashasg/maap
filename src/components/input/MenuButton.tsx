import { Button, type ButtonProps, Dropdown, Menu } from '@grafana/ui';
import { forwardRef, type ReactNode } from 'react';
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

export type MenuButtonProps = Omit<ButtonProps, 'children'> & {
  items: MenuButtonItem[];
  onAction?: (id: string) => void;
  isDisabled?: boolean;
};

export const MenuButton = forwardRef<HTMLButtonElement, MenuButtonProps>(function MenuButton(
  {
    items,
    onAction,
    isDisabled,
    disabled,
    'aria-label': ariaLabel,
    fill = 'text',
    variant = 'secondary',
    ...buttonProps
  },
  ref,
) {
  const { t, labels } = useMessages();

  const menu = (
    <Menu ariaLabel={ariaLabel ?? t(labels.more)} size="sm" style={{ minWidth: 140 }}>
      {items.map(item => (
        <Button
          key={item.id}
          role="menuitem"
          data-role="menuitem"
          data-disabled={item.disabled ? 'true' : undefined}
          disabled={item.disabled}
          data-test={item['data-test']}
          fill="text"
          fullWidth
          size="sm"
          style={{ justifyContent: 'flex-start' }}
          tabIndex={-1}
          variant="secondary"
          onClick={() => {
            item.onAction?.(item.id);
            onAction?.(item.id);
          }}
        >
          {item.icon && (
            <span aria-hidden="true" style={{ display: 'inline-flex' }}>
              {item.icon}
            </span>
          )}
          <span>{item.label}</span>
        </Button>
      ))}
    </Menu>
  );

  return (
    <Dropdown overlay={menu} placement="bottom-start">
      <Button
        {...buttonProps}
        ref={ref}
        aria-label={ariaLabel ?? t(labels.more)}
        disabled={isDisabled ?? disabled}
        fill={fill}
        variant={variant}
      >
        <Ellipsis size={16} />
      </Button>
    </Dropdown>
  );
});
