import type { ReactNode } from "react";

export function MapNotice({ retry, children }: { retry?: () => void; children: ReactNode }) {
  return (
    <div className="part-problem map-notice" role="status">
      <strong>{children}</strong>
      {retry && (
        <button type="button" className="outline-new" onClick={retry}>
          Try again
        </button>
      )}
    </div>
  );
}
