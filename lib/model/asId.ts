import type { AnyId } from "./ids";

export const asId = (text: string) => text as AnyId;
export const newId = () => asId(crypto.randomUUID());
