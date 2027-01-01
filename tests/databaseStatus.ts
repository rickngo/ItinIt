/** The status that Supabase answers with, as https://docs.postgrest.org/en/v14/references/errors.html says. */
export function databaseStatus(code: string | undefined, signedIn: boolean) {
  if (!code) return 500;
  const exact: Record<string, number> = {
    "42501": signedIn ? 403 : 401,
    "23503": 409,
    "23505": 409,
    "25006": 405,
    "42883": 404,
    "42P01": 404,
    "42P17": 500,
    P0001: 400,
    PGRST202: 404,
  };
  const classes: Record<string, number> = {
    "08": 503,
    "09": 500,
    "0L": 403,
    "0P": 403,
    "25": 500,
    "28": 403,
    "2D": 500,
    "38": 500,
    "39": 500,
    "3B": 500,
    "40": 500,
    "53": 503,
    "54": 500,
    "55": 500,
    "57": 500,
    "58": 500,
    F0: 500,
    HV: 500,
    P0: 500,
    XX: 500,
  };
  return exact[code] ?? classes[code.slice(0, 2)] ?? 400;
}
