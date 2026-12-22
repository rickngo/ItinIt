import { message } from "./message";

export function saveError(error: unknown) {
  if (error instanceof DOMException && error.name === "QuotaExceededError")
    return "This device is out of storage. Free up space and try again.";
  return message(error, "Couldn’t save. Try again.");
}
