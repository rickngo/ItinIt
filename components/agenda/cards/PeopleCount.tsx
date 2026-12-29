import { Users } from "lucide-react";

export const PeopleCount = ({ count }: { count: number }) => (
  <span className="ag-people-count">
    <Users size={12} aria-hidden="true" />
    {count}
  </span>
);
