import { useState } from "react";
import { Minus, Plus, LocateFixed } from "lucide-react";
import { type Festival, type Plan } from "./model";
export function Campus({
  f,
  p,
  select,
  focus = "",
  large = false,
}: {
  f: Festival;
  p: Plan;
  select: (id: string) => void;
  focus?: string;
  large?: boolean;
}) {
  const [zoom, set] = useState(1);
  const cols = f.venues.length <= 12 ? 4 : 6,
    rows = Math.max(2, Math.ceil(f.venues.length / cols)),
    w = cols * 116,
    h = rows * 79 + 36;
  const xy = (i: number) => [
    56 + 116 * (i % cols) + (Math.floor(i / cols) % 2 ? 13 : -5),
    57 + 79 * Math.floor(i / cols),
  ];
  return (
    <div className={"campus " + (large ? "large" : "")}>
      <div className="pan">
        <div
          className="drawing"
          style={{
            width: zoom * 100 + "%",
            minWidth: large ? Math.max(500, w) + "px" : undefined,
          }}
        >
          <svg
            viewBox={"0 0 " + w + " " + h}
            aria-label="Schematic venue map"
            width="100%"
          >
            <defs>
              <pattern
                id="tiles"
                width="15"
                height="15"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M0 15V0H15"
                  fill="none"
                  stroke="#284255"
                  strokeWidth=".7"
                />
              </pattern>
              <pattern
                id="road"
                width="232"
                height="158"
                patternUnits="userSpaceOnUse"
              >
                <path
                  d="M-12 13H232M0 92H240M0 13L20 92L0 171 M116 13L136 92L116 171 M232 13L252 92L232 171 M-3 0L0 13 M113 0L116 13 M229 0L232 13"
                  stroke="#294056"
                  strokeWidth="7"
                  fill="none"
                />
              </pattern>
            </defs>
            <rect width={w} height={h} fill="#101d2c" />
            <rect width={w} height={h} fill="url(#tiles)" />
            <rect width={w} height={h} fill="url(#road)" />
            {Array.from({ length: rows * cols }, (_, i) => {
              let [x, y] = xy(i);
              return (
                <g transform={"translate(" + x + " " + y + ")"} key={i}>
                  {[-42, 31, 40, -30].map((a, k) => (
                    <g
                      key={k}
                      transform={
                        "translate(" +
                        a +
                        " " +
                        (-29 + ((i * 73 + k * 107) % 47)) +
                        ")"
                      }
                    >
                      <circle r="6" fill="#0b2029" />
                      <circle r="5" cy="-2" fill="#1e4e51" stroke="#337073" />
                    </g>
                  ))}
                  <g transform={"skewX(14) translate(-32 -23)"}>
                    <path
                      d={
                        i % 3 === 0
                          ? "M0 0h57v18H23v20H0z"
                          : i % 3 === 1
                            ? "M0 0h22v22h19V0h20v40H0z"
                            : "M0 0h59v35H0z"
                      }
                      fill="#30495e"
                      stroke="#57718b"
                      strokeWidth="1.4"
                    />
                    <path d="M4 5h13v8H4Z M45 5h9v9h-9Z" fill="#253c51" />
                  </g>
                </g>
              );
            })}
            <path
              d={"M0 " + (h - 21) + "H" + w}
              stroke="#6f97ad"
              strokeDasharray="6 7"
              opacity=".55"
            />
          </svg>
          {f.venues.map((v, i) => {
            const [x, y] = xy(i);
            return (
              <button
                key={v.id}
                title={v.name}
                aria-label={v.name + " on map"}
                className={
                  "pin " +
                  (focus === v.id ? "focus " : "") +
                  (p.closed.includes(v.id) ? "closed" : "")
                }
                style={{ top: (y / h) * 100 + "%", left: (x / w) * 100 + "%" }}
                onClick={() => select(v.id)}
              >
                {String(i + 1).padStart(2, "0")}
              </button>
            );
          })}
        </div>
      </div>
      {large && (
        <div className="zooms">
          {[
            [-0.5, Minus],
            [0, LocateFixed],
            [0.5, Plus],
          ].map(([k, I]: any) => (
            <button
              key={k}
              aria-label={
                k === 0 ? "Reset zoom" : k > 0 ? "Zoom in" : "Zoom out"
              }
              onClick={() => set(k ? Math.min(3, Math.max(1, zoom + k)) : 1)}
            >
              <I />
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
