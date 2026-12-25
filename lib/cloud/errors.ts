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
