export function ActionForm({ label, description, children }) {
  return (
    <div
      style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}
    >
      <div style={{ display: 'grid', gap: 8 }}>
        <strong>{label}</strong>
        <span style={{ color: 'var(--gf-text-secondary)' }}>{description}</span>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>{children}</div>
    </div>
  );
}
