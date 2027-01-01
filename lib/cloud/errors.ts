import type { Trip } from "../model";

export class CloudConflictError extends Error {
  latest?: Trip;
  constructor(message = "Someone else changed this too.") {
    super(message);
    this.name = "CloudConflictError";
  }
}

export class TripAccessError extends Error {
  constructor() {
    super("You no longer have access to this trip.");
    this.name = "TripAccessError";
  }
}

export class SignInError extends Error {
  constructor(options?: ErrorOptions) {
    super("Your sign-in has ended. Reload the page to sign in again.", options);
    this.name = "SignInError";
  }
}

export class DamagedTripError extends Error {
  constructor(options?: ErrorOptions) {
    super("This trip is damaged, so changes can’t be saved.", options);
    this.name = "DamagedTripError";
  }
}

/** Trying again can’t save this change. */
export const isFinal = (e: unknown) => e instanceof TripAccessError || e instanceof DamagedTripError;

export class ConnectionError extends Error {
  constructor(options?: ErrorOptions) {
    super("Couldn’t connect. Check your connection and try again.", options);
    this.name = "ConnectionError";
  }
}

export function databaseMessage({ code, message }: { code?: string; message: string }) {
  return code && ["22023", "40001", "42501"].includes(code)
    ? message
    : "Something went wrong. Please try again.";
}
