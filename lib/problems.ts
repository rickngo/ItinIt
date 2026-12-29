/** Everything that breaks in a way nobody planned for comes through here, so that it can be reported from one place. */
export function noteProblem(what: string, error: unknown) {
  console.error(what, error);
}
