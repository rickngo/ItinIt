import { storedKeys } from "../storage";

export const mayBeSignedIn = () => storedKeys().some((key) => /^sb-.+-auth-token/.test(key));

export const signedInBefore = "itinit.signed-in";

export function rememberSignedIn(signedIn: boolean) {
  const seconds = signedIn ? 365 * 24 * 60 * 60 : 0;
  document.cookie = `${signedInBefore}=1; Path=/; Max-Age=${seconds}; SameSite=Lax`;
}
