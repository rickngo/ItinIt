type Container = Element | null | undefined;

export function markField(container: Container, field: string | undefined, errorId: string) {
  const target = container?.querySelector<HTMLElement>('[data-field="' + field + '"]');
  const details = target?.closest("details");
  if (details) details.open = true;
  requestAnimationFrame(() => {
    target?.setAttribute("aria-describedby", errorId);
    target?.focus();
  });
}

export function clearMarks(container: Container, errorId: string) {
  container
    ?.querySelectorAll('[aria-describedby="' + errorId + '"]')
    .forEach((el) => el.removeAttribute("aria-describedby"));
}
