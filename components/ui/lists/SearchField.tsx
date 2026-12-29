import { Search } from "lucide-react";

export function SearchField({
  label,
  placeholder = label,
  query,
  search,
}: {
  label: string;
  placeholder?: string;
  query: string;
  search: (query: string) => void;
}) {
  return (
    <label className="search-input">
      <Search size={16} aria-hidden="true" />
      <input
        aria-label={label}
        placeholder={placeholder}
        value={query}
        onChange={(e) => search(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Escape" || !query) return;
          e.preventDefault();
          search("");
        }}
      />
    </label>
  );
}
