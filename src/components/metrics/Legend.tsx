import type { LegendItem } from 'chart.js/auto';
import { colord } from 'colord';

export function Legend({
  items = [],
  onClick,
}: {
  items: any[];
  onClick: (index: LegendItem) => void;
}) {
  if (!items.find(({ text }) => text)) {
    return null;
  }

  return (
    <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', justifyContent: 'center' }}>
      {items.map(item => {
        const { text, fillStyle, hidden } = item;
        const color = colord(fillStyle);

        return (
          <button
            type="button"
            key={text}
            aria-pressed={!hidden}
            onClick={() => onClick(item)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 8,
              minWidth: 0,
              minHeight: 24,
              cursor: 'pointer',
              color: hidden ? 'var(--gf-text-secondary)' : 'inherit',
              textDecoration: hidden ? 'line-through' : undefined,
              lineHeight: '20px',
            }}
          >
            <span
              aria-hidden
              style={{
                flexShrink: 0,
                width: 8,
                height: 8,
                borderRadius: '50%',
                backgroundColor: color.alpha(color.alpha() + 0.2).toHex(),
              }}
            />
            <span
              style={{
                maxWidth: 300,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {text}
            </span>
          </button>
        );
      })}
    </div>
  );
}
