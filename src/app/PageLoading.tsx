export function PageLoading() {
  return (
    <div
      data-slot="loading"
      role="status"
      aria-label="Loading"
      style={{
        position: 'absolute',
        inset: 0,
        display: 'grid',
        placeContent: 'center',
        placeItems: 'center',
        gap: 4,
        pointerEvents: 'none',
      }}
    >
      Loading
      <progress aria-hidden="true" />
    </div>
  );
}
