import { type CSSProperties, type ReactNode, useRef } from "react";
import { formatDate } from "@/lib/model";
import { useColumns } from "../hooks/useColumns";

const firstColumn = { narrowest: 210, share: 0.22, widest: 300 };
const headingWidth = (table: number) =>
  Math.min(firstColumn.widest, Math.max(firstColumn.narrowest, table * firstColumn.share));
const headingStyle = {
  "--day-heading": `clamp(${firstColumn.narrowest}px, ${firstColumn.share * 100}cqi, ${firstColumn.widest}px)`,
} as CSSProperties;

export type DayTableRow = {
  id: string;
  stay?: string;
  selected?: boolean;
  gap?: boolean;
  heading: ReactNode;
  cell: (day: string) => ReactNode;
};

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
    <div ref={box} className="day-tables" style={headingStyle}>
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
