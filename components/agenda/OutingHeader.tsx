import {
  type CSSProperties,
  type HTMLAttributes,
  type ReactNode,
  type RefObject,
  useEffect,
  useEffectEvent,
  useId,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import { Backpack } from "lucide-react";

type Props = {
  title: string;
  space: number;
  height: number;
  expanded: boolean;
  dragging: boolean;
  drag: HTMLAttributes<HTMLElement>;
  children: ReactNode;
};

export function OutingHeader({ title, space, height, expanded, dragging, drag, children }: Props) {
  const id = useId();
  const header = useRef<HTMLDivElement>(null);
  const edge = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const [measured, setMeasured] = useState(0);
  const [mode, setMode] = useState<"closed" | "preview" | "pinned">("closed");
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const suppressFocus = useRef(false);
  const dismissedOnEdge = useRef(false);
  const empty = !Number.isFinite(space);
  const collapsed = !empty && space < measured + 3;
  const lifted = collapsed && !dragging && (mode !== "closed" || expanded);
  usePeekScroll(header, edge, mode === "pinned" && collapsed);
  useLayoutEffect(() => {
    const node = header.current!;
    const content = node.firstElementChild as HTMLElement;
    const measure = () => setMeasured(content.offsetHeight);
    const observer = new ResizeObserver(measure);
    measure();
    observer.observe(content);
    return () => observer.disconnect();
  }, []);
  useEffect(() => () => clearTimeout(timer.current), []);
  function preview() {
    if (collapsed && !dragging && !suppressFocus.current)
      setMode((current) => (current === "closed" ? "preview" : current));
  }
  function clearPreview() {
    clearTimeout(timer.current);
    timer.current = undefined;
  }
  function leave() {
    clearPreview();
    if (!expanded) setMode((current) => (current === "preview" ? "closed" : current));
  }
  // The card's own surface: its edge, its header and the space around its stops.
  function onCard(target: EventTarget | null) {
    return (
      target instanceof Node &&
      (target === edge.current?.parentElement ||
        !!edge.current?.contains(target) ||
        !!header.current?.contains(target))
    );
  }
  const hoverCard = useEffectEvent((event: PointerEvent) => {
    const card = event.currentTarget;
    if (event.type === "pointerout") {
      if (event.target === card && !onCard(event.relatedTarget)) leave();
    } else if (
      event.target === card &&
      event.pointerType === "mouse" &&
      mode === "closed" &&
      collapsed &&
      !dragging
    ) {
      if (!timer.current) timer.current = setTimeout(preview, 240);
    }
  });
  useEffect(() => {
    const card = edge.current!.parentElement!;
    const hover = (event: PointerEvent) => hoverCard(event);
    card.addEventListener("pointermove", hover);
    card.addEventListener("pointerout", hover);
    return () => {
      card.removeEventListener("pointermove", hover);
      card.removeEventListener("pointerout", hover);
    };
  }, []);
  function dismiss(focus: boolean) {
    clearPreview();
    dismissedOnEdge.current = edge.current?.matches(":hover") ?? false;
    setMode("closed");
    if (focus) {
      suppressFocus.current = true;
      button.current?.focus({ preventScroll: true });
      suppressFocus.current = false;
    }
  }
  const onDismiss = useEffectEvent(dismiss);
  useEffect(() => {
    if (!lifted) return;
    const region = header.current!.closest(".ag-region")!;
    function outside(event: Event) {
      const target = event.target as Node;
      if (
        expanded ||
        header.current?.contains(target) ||
        edge.current?.contains(target) ||
        region.querySelector(".ag-suggestions")?.contains(target)
      )
        return;
      onDismiss(false);
    }
    function escape(event: KeyboardEvent) {
      if (event.key === "Escape" && !expanded) {
        event.preventDefault();
        onDismiss(true);
      }
    }
    document.addEventListener("pointerdown", outside);
    document.addEventListener("focusin", outside);
    document.addEventListener("keydown", escape);
    return () => {
      document.removeEventListener("pointerdown", outside);
      document.removeEventListener("focusin", outside);
      document.removeEventListener("keydown", escape);
    };
  }, [lifted, expanded]);
  function toggle() {
    if (!collapsed) return;
    if (mode === "pinned") dismiss(true);
    else setMode("pinned");
  }
  return (
    <>
      {lifted && (
        <div
          className="ag-outing-frame"
          aria-hidden="true"
          style={{ "--outing-lift": measured + "px" } as CSSProperties}
        />
      )}
      <div
        className="ag-outing-edge"
        ref={edge}
        onClick={toggle}
        onPointerMove={(event) => {
          // Layout changes under a stationary pointer must not reopen a dismissed peek.
          if (
            event.pointerType !== "mouse" ||
            mode !== "closed" ||
            !collapsed ||
            dragging ||
            dismissedOnEdge.current
          )
            return;
          if (button.current?.contains(event.target as Node)) preview();
          else if (!timer.current) timer.current = setTimeout(preview, 240);
        }}
        onPointerLeave={(event) => {
          dismissedOnEdge.current = false;
          if (onCard(event.relatedTarget)) return;
          leave();
        }}
      >
        <div className="ag-outing-grip" {...drag} />
        {collapsed && (
          <button
            ref={button}
            type="button"
            aria-label={"Outing details for " + title}
            data-hint="Outing"
            aria-expanded={lifted}
            aria-controls={id}
            onFocus={preview}
          >
            <Backpack size={14} aria-hidden="true" />
          </button>
        )}
      </div>
      <div
        id={id}
        ref={header}
        className="ag-outing-heading"
        data-collapsed={collapsed}
        data-lifted={lifted}
        data-compact={empty && height < measured}
        data-single-line={empty && height < 24}
        inert={collapsed && !lifted}
        onPointerLeave={(event) => {
          if (onCard(event.relatedTarget)) return;
          leave();
        }}
        onClickCapture={(event) => {
          if (collapsed && (event.target as Element).closest(".ag-suggestions-toggle")) setMode("pinned");
        }}
      >
        {children}
      </div>
    </>
  );
}

type ElementRef = RefObject<HTMLDivElement | null>;

function usePeekScroll(header: ElementRef, edge: ElementRef, pinned: boolean) {
  useLayoutEffect(() => {
    if (!pinned) return;
    const node = header.current!;
    const box = node.closest<HTMLElement>(".ag-scroll")!;
    const timeline = node.closest<HTMLElement>(".ag-timeline")!;
    const original = box.scrollTop;
    const limit = box.getBoundingClientRect().top + parseFloat(box.style.scrollPaddingTop || "0");
    const delta = Math.min(0, node.getBoundingClientRect().top - limit - 3);
    const extra = Math.max(0, -original - delta);
    if (extra) timeline.style.marginTop = extra + "px";
    box.scrollTop = original + delta + extra;
    const destination = box.scrollTop;
    let restore = true;
    const scroll = () => {
      if (Math.abs(box.scrollTop - destination) > 1) restore = false;
    };
    const select = (event: Event) => {
      if (
        (event.target as Element).closest(
          ".ag-event,.ag-region-header .ag-event-title,.ag-outing-edge,.ag-resize",
        ) &&
        !edge.current?.contains(event.target as Node)
      )
        restore = false;
    };
    box.addEventListener("scroll", scroll);
    box.addEventListener("pointerdown", select, true);
    box.addEventListener("dragstart", select, true);
    return () => {
      box.removeEventListener("scroll", scroll);
      box.removeEventListener("pointerdown", select, true);
      box.removeEventListener("dragstart", select, true);
      if (extra) {
        timeline.style.marginTop = "";
        if (!restore) box.scrollTop -= extra;
      }
      if (restore) box.scrollTop = original;
    };
  }, [pinned, header, edge]);
}
