import { memo } from "react";
import type { Design } from "./Appearance";

export function Swallow() {
  return (
    <>
      <svg viewBox="0 0 51 39" aria-hidden="true" fill="currentColor">
        <path d="M1 24c9 1 15-.6 20-3.7C16 14 13 6 12 1c11 6 17 9 21 14 6-2 10-7 14-2l4 1.5-6 1C34 29 23.5 27.8 19 28l-17 9 10-11z" />
        <path
          d="M27 24c-2-5-6-9-9-14 8 4 14 8 16 11z"
          fill="var(--art-paper)"
          opacity=".55"
        />
        <path d="M32 14Q38 4 44 1l-4 9Z" fill="var(--sun)" />
      </svg>
      <span>ItinIt</span>
    </>
  );
}
function Pagoda() {
  return (
    <g fill="currentColor" transform="translate(294 6)">
      <path d="M-.8 0h1.6l.5 20h-2.6Z" />
      <circle r="1.6" cy="3" />
      {Array.from({ length: 6 }, (_, i) => (
        <path
          key={i}
          d={"M-2 " + (6 + 1.8 * i) + "h4"}
          stroke="currentColor"
          strokeWidth="1.05"
        />
      ))}
      {[0, 1, 2, 3, 4].map((i) => (
        <g
          key={i}
          transform={
            "translate(0 " +
            (16 + i * 10.5) +
            ") scale(" +
            (1 + 0.118 * i) +
            " 1)"
          }
        >
          <path d="M-16 6Q-7 6-2 0H2Q7 6 16 6l1-1-1 2-8 1v2h-2v5H-6v-5h-2V8l-8-1-1-2z" />
          <path
            d="M-6.5 9h13M-4 10v2M4 10v2M0 10v2"
            stroke="var(--mist)"
            strokeWidth=".7"
          />
        </g>
      ))}
    </g>
  );
}
function Pine({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g
      fill="currentColor"
      transform={`translate(${x.toFixed(2)} ${y.toFixed(2)}) scale(${s.toFixed(3)})`}
    >
      <path d="M-.8 2l.2-8-7 .4 4-3-2.4.1 4.3-3.3-3.8.5 3.6-3.6-1.9.7L0-22l3.1 8-2-.5 3.9 4-3.5-.65L6-7.3 3-8l4 2.5L.6-6l.4 8Z" />
    </g>
  );
}
function Daybreak({ kyoto }: { kyoto: boolean }) {
  return (
    <svg
      className="mountains"
      viewBox="0 0 540 96"
      preserveAspectRatio="xMidYMax meet"
      aria-hidden="true"
    >
      <circle cx="207" cy="40" r="27" fill="var(--sun)" />
      <path
        d="M131 29h76m-54 4h26m39 8h60m-69 3h30M114 52h49"
        stroke="var(--art-paper)"
        strokeLinecap="round"
        strokeWidth="2"
      />
      <path
        fill="var(--haze)"
        d="M11 92q33-6 46-15l36-14 25-5 12 1 17-4 24-2 24-8 9 2 8-4 27 7 20-8 17-2 7 1 40-15 20 4 23 11 16-3 19 12 49 13 35 20 35 12z"
      />
      <path
        fill="var(--ridge)"
        d="M0 96q46-5 88-23l21-9 17-4 16-10 17-3 28 12 22 6 39-6 20-7 13 2 21 7 27 3 41-15 15-2 18 10 27 6 33 15 22 8 44 10z"
      />
      <path
        fill="var(--mist)"
        d="M15 96q62-7 93-16l22-7 10-1 17-5 17-2 38 1 45-3 86 5 44 10 44 18Z"
      />
      <path
        stroke="var(--art-paper)"
        strokeWidth="2"
        strokeLinecap="round"
        d="M174 71h91m-78 5h51m-91 3h69m111-20h47m-38-4h47"
      />
      <g color="var(--slate)">
        {kyoto && <Pagoda />}
        <path
          fill="currentColor"
          d="M143 96q38-12 74-9l15-5 28-3 12-7 23-6 18 4 13-1 23 9 14 5 19 1 31 12z"
        />
        {Array.from({ length: 39 }, (_, i) => (
          <Pine
            key={i}
            x={238 + i * 3.25}
            y={72 + Math.abs(i - 19) * 0.75 + Math.sin(i * 2) * 2}
            s={0.15 + 0.34 * (1 + Math.sin(i * 1.8))}
          />
        ))}
      </g>
      <g color="var(--forest)">
        <path
          fill="currentColor"
          d="M42 96q22-6 34-13t30-2q9-8 14-7l10-4 24 10 40 5 43 11zm192 0 53-10q19-6 35-5l27-7 15-6 20 4 10 6 29 6 15 6 61 6Z"
        />
        {Array.from({ length: 34 }, (_, i) => (
          <Pine
            key={i}
            x={296 + i * 4.7}
            y={74 + Math.abs(i - 15) * 0.98}
            s={
              0.09 +
              (1 - Math.abs(i - 15) / 20) * (0.65 + 0.5 * Math.cos(i * 2.31))
            }
          />
        ))}
        {Array.from({ length: 24 }, (_, i) => (
          <Pine
            key={"l" + i}
            x={71 + i * 4.8}
            y={76 + Math.abs(i - 10) * 1.2 + Math.cos(i)}
            s={0.09 + (0.39 + 0.32 * Math.sin(i * 2))}
          />
        ))}
      </g>
      <g
        fill="none"
        stroke="var(--slate)"
        strokeWidth="1.5"
        strokeLinecap="round"
      >
        <path d="M105 27q6 0 9 4 2-5 8-7m2 12q4-1 6 2 3-4 7-4m-2-17q4 0 6 3 3-4 6-4" />
      </g>
    </svg>
  );
}
function Flower({
  x,
  y,
  r,
  s,
}: {
  x: number;
  y: number;
  r: number;
  s: number;
}) {
  return (
    <g
      transform={
        "translate(" + x + " " + y + ") rotate(" + r + ") scale(" + s + ")"
      }
      fill="var(--petal)"
      stroke="currentColor"
      strokeWidth=".95"
      strokeLinejoin="round"
    >
      {[0, 72, 144, 216, 288].map((n) => (
        <g key={n} transform={"rotate(" + n + ")"}>
          <path d="M0 0C-4-4-14-15-3-18l3 3 3-3C12-14 8-5 0 0Z" />
          <path
            fill="none"
            strokeWidth=".5"
            d="M-1-2q-4-4-4-10M1-2q5-6 3-11M0-5v-5"
          />
        </g>
      ))}
      <circle r="2.3" fill="currentColor" />
      {[0, 60, 120, 180, 240, 300].map((n) => (
        <g key={n} transform={"rotate(" + n + ")"}>
          <path d="M0 0v-6" />
          <circle cy="-6" r=".7" fill="currentColor" />
        </g>
      ))}
    </g>
  );
}
function Blossom() {
  return (
    <svg className="blossom" viewBox="-8 -6 430 105" aria-hidden="true">
      <g stroke="currentColor" fill="none" strokeLinecap="round">
        <path
          strokeWidth="1.8"
          d="M12 86Q118 93 227 49T403 15M96 80Q153 62 184 16M157 67q30-18 37-35M196 60q50 8 107-10M225 50q56-34 71-46"
        />
        <path d="M105 77q23-16 27-32M151 51q11-25 9-32M253 61q47 0 77 18M298 51q22 0 50-14M235 45q39-24 44-35M307 23q34 6 52 4M324 21q23-9 34-20" />
        {[
          [94, 81, -32],
          [132, 65, 126],
          [160, 36, 239],
          [183, 30, -65],
          [201, 58, 10],
          [232, 44, -75],
          [269, 18, 213],
          [314, 22, -28],
          [326, 19, 15],
          [358, 27, -23],
          [272, 58, 4],
          [299, 54, -36],
          [317, 70, 32],
          [365, 15, -14],
        ].map(([x, y, r], i) => (
          <g
            key={i}
            transform={"translate(" + x + " " + y + ") rotate(" + r + ")"}
          >
            <path fill="var(--branch)" d="M0 0Q11-9 25-2 17 7 0 0Z" />
            <path d="m0 0 20-2" />
          </g>
        ))}
      </g>
      {[
        [128, 47, 21, 0.7],
        [161, 21, -4, 0.55],
        [185, 28, 9, 0.85],
        [195, 51, 24, 0.6],
        [258, 25, 10, 0.8],
        [283, 14, 41, 0.61],
        [294, 55, 25, 1],
        [325, 71, 57, 0.55],
        [344, 36, -3, 0.8],
        [362, 18, 33, 0.5],
      ].map(([x, y, r, s], i) => (
        <Flower key={i} {...{ x, y, r, s }} />
      ))}
    </svg>
  );
}
export const TripArtwork = memo(function TripArtwork({
  design,
  destination,
}: {
  design: Design;
  destination: string;
}) {
  return (
    <div className="trip-art" aria-hidden="true">
      {design === "daybreak" ? (
        <Daybreak kyoto={/\bkyoto\b|京都/i.test(destination)} />
      ) : (
        <Blossom />
      )}
    </div>
  );
});
