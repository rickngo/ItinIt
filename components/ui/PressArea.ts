import { type ComponentProps, createElement, type MouseEventHandler } from "react";

type Area = "article" | "dialog" | "div" | "li";

export function PressArea<Tag extends Area>({
  as,
  onPress,
  ...rest
}: Omit<ComponentProps<Tag>, "onClick"> & { as: Tag; onPress?: MouseEventHandler }) {
  const tag: string = as;
  return createElement(tag, { ...rest, onClick: onPress });
}
