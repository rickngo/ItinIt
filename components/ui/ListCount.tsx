export function ListCount({
  shown,
  total,
  one,
  many,
}: Record<"shown" | "total", number> & Record<"one" | "many", string>) {
  return (
    <span className="list-count">
      {shown === total ? `${total} ${total === 1 ? one : many}` : `${shown} of ${total}`}
    </span>
  );
}
