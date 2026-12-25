type Container = Element | null | undefined;

export function markField(container: Container, field: string | undefined, errorId: string) {
  const target = container?.querySelector<HTMLElement>('[data-field="' + field + '"]');
  const details = target?.closest("details");
  if (details) details.open = true;
  target?.setAttribute("aria-describedby", errorId);
  target?.focus();
}

export const markedField = (container: Element, errorId: string | undefined) =>
  errorId ? container.querySelector<HTMLElement>('[aria-describedby="' + errorId + '"]') : null;

export function clearMarks(container: Container, errorId: string) {
  container
    ?.querySelectorAll('[aria-describedby="' + errorId + '"]')
    .forEach((el) => el.removeAttribute("aria-describedby"));
}
