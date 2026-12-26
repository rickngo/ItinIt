export function ZoneLine({ name, top, labeled }: { name: string; top?: number; labeled?: boolean }) {
  return (
    <div className="ag-zone" role="separator" aria-label={name} data-first={top === 0} style={{ top }}>
      {labeled && <span aria-hidden="true">{name}</span>}
    </div>
  );
}
