import { type ReactNode, useRef } from "react";
import { formatDate } from "@/lib/model";
import { useColumns } from "../hooks/useColumns";

/** As in day-table.css. */
const headingWidth = (table: number) => Math.min(300, Math.max(210, table * 0.22));

export type DayTableRow = {
  id: string;
  stay?: string;
  selected?: boolean;
  /** A row of what is still missing, without anything of its own to open. */
  gap?: boolean;
  heading: ReactNode;
  cell: (day: string) => ReactNode;
};

/** A row for each thing and a column for each day. Days that don’t fit go on in a table below. */
export function DayTable({
  label,
  heading,
  days,
  rows,
}: {
  label: string;
  heading: string;
  days: string[];
  rows: DayTableRow[];
}) {
  const box = useRef<HTMLDivElement>(null);
  const columns = useColumns(box, { narrowest: 146, before: headingWidth });
  return (
    <div ref={box} className="day-tables">
      {Array.from({ length: Math.ceil(days.length / columns) }, (_, part) => {
        const shown = days.slice(part * columns, (part + 1) * columns);
        const filled = rows
          .map((row) => ({ ...row, cells: shown.map((day) => ({ day, content: row.cell(day) })) }))
          .filter((row) => row.cells.some((cell) => !!cell.content));
        return (
          <table key={part} className="day-table" aria-label={label}>
            <thead>
              <tr>
                <th scope="col">{heading}</th>
                {shown.map((day) => (
                  <th key={day} scope="col">
                    <time dateTime={day}>
                      {formatDate(day, { weekday: "short", month: "short", day: "numeric" })}
                    </time>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {filled.map(({ id, stay, selected, gap, heading, cells }) => (
                <tr key={id} data-stay={stay} data-selected={selected} data-gap={gap}>
                  <th scope="row">{heading}</th>
                  {cells.map(({ day, content }) => (
                    <td key={day} data-night={day} data-filled={!!content}>
                      {content}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        );
      })}
    </div>
  );
}
