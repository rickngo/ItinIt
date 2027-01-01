import type { Names } from "./saveProfile";

export function ProfileNames({
  names,
  change,
  disabled,
}: {
  names: Names;
  change: (names: Partial<Names>) => void;
  disabled: boolean;
}) {
  const { first, last, preferred } = names;
  return (
    <>
      <div className="fields">
        <label>
          First name
          <input
            data-autofocus
            required
            autoComplete="given-name"
            value={first}
            disabled={disabled}
            onChange={(e) => change({ first: e.target.value })}
          />
        </label>
        <label>
          Last name (optional)
          <input
            autoComplete="family-name"
            value={last}
            disabled={disabled}
            onChange={(e) => change({ last: e.target.value })}
          />
        </label>
      </div>
      <label>
        Preferred display name (optional)
        <input
          autoComplete="nickname"
          placeholder={first.trim()}
          value={preferred}
          disabled={disabled}
          onChange={(e) => change({ preferred: e.target.value })}
        />
      </label>
      <p>
        You’ll appear as <strong>{preferred.trim() || first.trim() || "…"}</strong>.
      </p>
    </>
  );
}
