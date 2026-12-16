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
        placeItems: 'center',
        pointerEvents: 'none',
      }}
    >
      <progress aria-hidden="true" />
    </div>
  );
}
