function showsNoScrollbar(element: HTMLElement) {
  const { borderLeftWidth, borderRightWidth, borderTopWidth, borderBottomWidth } = getComputedStyle(element);
  const across = element.offsetWidth - element.clientWidth;
  const down = element.offsetHeight - element.clientHeight;
  return (
    across - parseFloat(borderLeftWidth) - parseFloat(borderRightWidth) < 1 &&
    down - parseFloat(borderTopWidth) - parseFloat(borderBottomWidth) < 1
  );
}

// Outside: The picture is drawn with scrollbars that the page itself doesn’t show.
export const hiddenScrollbars = {
  name: "hidden-scrollbars",
  afterClone({ nodeMap }: { nodeMap?: unknown }) {
    if (!(nodeMap instanceof Map)) return;
    for (const [copy, shown] of nodeMap)
      if (copy instanceof HTMLElement && shown instanceof HTMLElement && showsNoScrollbar(shown))
        copy.style.scrollbarWidth = "none";
  },
};
