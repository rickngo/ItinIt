export function createPause() {
  let timer: number | undefined;
  function stop() {
    window.clearTimeout(timer);
    timer = undefined;
  }
  return {
    start(run: () => void, after: number) {
      stop();
      timer = window.setTimeout(() => {
        timer = undefined;
        run();
      }, after);
    },
    stop,
    running: () => timer !== undefined,
  };
}

export function every(time: number, run: () => void) {
  const timer = window.setInterval(run, time);
  return () => window.clearInterval(timer);
}

export function eachFrame(draw: (now: number) => void) {
  let frame = window.requestAnimationFrame(function step(now) {
    frame = window.requestAnimationFrame(step);
    draw(now);
  });
  return () => window.cancelAnimationFrame(frame);
}
