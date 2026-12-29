import type { LucideIcon } from "lucide-react";
import { MenuChoice } from "./MenuChoice";

export function MenuRow({
  icon: Icon,
  words,
  ...choice
}: {
  icon: LucideIcon;
  words: string;
  danger?: boolean;
  disabled?: boolean;
  choose: () => void;
}) {
  return (
    <MenuChoice mark={<Icon size={16} aria-hidden="true" />} {...choice}>
      {words}
    </MenuChoice>
  );
}
