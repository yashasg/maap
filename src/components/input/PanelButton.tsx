import { Button, type ButtonProps } from '@grafana/ui';
import { useGlobalState } from '@/components/hooks';
import { PanelLeft } from '@/components/icons';

export function PanelButton({
  onPress,
  onClick,
  isDisabled,
  disabled,
  ...props
}: Omit<ButtonProps, 'children'> & { onPress?: ButtonProps['onClick']; isDisabled?: boolean }) {
  const [isCollapsed, setIsCollapsed] = useGlobalState('sidenav-collapsed');
  return (
    <Button
      aria-label="Toggle sidebar"
      aria-expanded={!isCollapsed}
      onClick={event => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        if (onPress) onPress(event);
        else setIsCollapsed(!isCollapsed);
      }}
      disabled={isDisabled ?? disabled}
      variant="secondary"
      fill="text"
      {...props}
    >
      <PanelLeft size={16} />
    </Button>
  );
}
