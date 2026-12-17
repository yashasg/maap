import { Button, Input } from '@grafana/ui';
import { Eye, EyeOff } from 'lucide-react';
import { type ComponentProps, useState } from 'react';
import styles from './CredentialInput.module.css';

export function PasswordInput(props: ComponentProps<typeof Input>) {
  const [visible, setVisible] = useState(false);
  const Icon = visible ? EyeOff : Eye;
  return (
    <Input
      {...props}
      className={[styles.field, props.className].filter(Boolean).join(' ')}
      type={visible ? 'text' : 'password'}
      suffix={
        <Button
          type="button"
          variant="secondary"
          fill="text"
          size="sm"
          aria-label={visible ? 'Hide password' : 'Show password'}
          onClick={() => setVisible(!visible)}
        >
          <Icon size={16} aria-hidden />
        </Button>
      }
    />
  );
}
