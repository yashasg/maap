'use client';

import { Tab } from '@grafana/ui';
import { type KeyboardEvent, type ReactNode, useId, useState } from 'react';

export interface ReportTabsProps {
  items: { id: string; label: ReactNode; content: ReactNode }[];
  value?: string;
  defaultValue?: string;
  onChange?: (value: string) => void;
  'aria-label': string;
}

export function ReportTabs({
  items,
  value,
  defaultValue,
  onChange,
  'aria-label': label,
}: ReportTabsProps) {
  const prefix = useId();
  const [selected, setSelected] = useState(defaultValue);
  const active = items.find(item => item.id === (value ?? selected)) ?? items[0];
  if (!active) return null;

  function moveFocus(event: KeyboardEvent<HTMLDivElement>) {
    if (!['Home', 'End', 'ArrowLeft', 'ArrowRight'].includes(event.key)) return;
    if (!(event.target instanceof HTMLElement)) return;
    const tabs = Array.from(event.currentTarget.querySelectorAll<HTMLElement>('[role="tab"]'));
    const index = tabs.indexOf(event.target);
    if (index < 0) return;
    event.preventDefault();
    if (event.key === 'Home') return tabs[0].focus();
    if (event.key === 'End') return tabs[tabs.length - 1].focus();

    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    const forward = rtl ? 'ArrowLeft' : 'ArrowRight';
    const step = event.key === forward ? 1 : -1;
    tabs[(index + step + tabs.length) % tabs.length].focus();
  }

  return (
    <div style={{ minWidth: 0 }}>
      <div
        role="tablist"
        aria-label={label}
        onKeyDown={moveFocus}
        style={{ display: 'flex', overflowX: 'auto' }}
      >
        {items.map(({ id, label }) => (
          <Tab
            key={id}
            id={`${prefix}-${id}`}
            active={active.id === id}
            tabIndex={active.id === id ? 0 : -1}
            aria-controls={`${prefix}-panel`}
            label={typeof label === 'string' ? label : ''}
            suffix={typeof label === 'string' ? undefined : () => <>{label}</>}
            onChangeTab={() => {
              if (active.id === id) return;
              if (value === undefined) setSelected(id);
              onChange?.(id);
            }}
          />
        ))}
      </div>
      <div
        key={active.id}
        id={`${prefix}-panel`}
        role="tabpanel"
        aria-labelledby={`${prefix}-${active.id}`}
        tabIndex={0}
        style={{ minWidth: 0, marginTop: 24 }}
      >
        {active.content}
      </div>
    </div>
  );
}
