import { storedKeys } from "../storage";

/** False only when this device holds no sign-in, and none that Google has yet to finish. */
export const mayBeSignedIn = () => storedKeys().some((key) => /^sb-.+-auth-token/.test(key));

/** Tells the server to send the planner along with the page. It only makes the next visit faster. */
export const signedInBefore = "itinit.signed-in";

export function rememberSignedIn(signedIn: boolean) {
  const seconds = signedIn ? 365 * 24 * 60 * 60 : 0;
  document.cookie = `${signedInBefore}=1; Path=/; Max-Age=${seconds}; SameSite=Lax`;
}
