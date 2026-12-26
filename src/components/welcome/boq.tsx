"use client";
// A real bill of quantities from the engine: pick a work head, see the working.
import * as React from "react";
import { animate, useInView, useReducedMotion } from "framer-motion";
import heads from "./sample-boq.json";
import s from "./welcome.module.css";

const TOTAL = 11655879;
const rupees = (n: number) => `₹${Math.round(n).toLocaleString("en-IN")}`;
const lakh = (n: number) => `₹${(n / 100000).toFixed(1)} L`;
const UNIT: Record<string, string> = { m2: "m²", m3: "m³" };
const most = Math.max(...heads.map((h) => h.amount));

function Count({ value }: { value: number }) {
  const ref = React.useRef<HTMLSpanElement>(null);
  const seen = useInView(ref, { once: true, margin: "-15%" });
  const still = useReducedMotion();
  React.useEffect(() => {
    if (!seen || still) return;
    const run = animate(0, value, { duration: 1.8, ease: [0.16, 1, 0.3, 1], onUpdate: (v) => ref.current && (ref.current.textContent = rupees(v)) });
    return () => run.stop();
  }, [seen, still, value]);
  return <span ref={ref}>{rupees(value)}</span>;
}

export function Boq() {
  const [k, setK] = React.useState(3);
  const [line, setLine] = React.useState(0);
  const head = heads[k];
  const item = head.items[Math.min(line, head.items.length - 1)];
  return (
    <section className={s.boq} id="boq">
      <div className={s.boqHead}>
        <h2>
          <Count value={TOTAL} />
          <span>and every rupee shows its working.</span>
        </h2>
        <p>The BOQ is measured from the same walls you walked past. Change a door or a floor finish, calculate again, and compare the two.</p>
      </div>
      <div className={s.boqBody}>
        <ul className={s.bars} aria-label="Work heads">
          {heads.map((h, i) => (
            <li key={h.title}>
              <button type="button" aria-pressed={i === k} onClick={() => (setK(i), setLine(0))}>
                <span>{h.title.replace(" (indicative)", "")}</span>
                <i aria-hidden>
                  <em style={{ width: `${(h.amount / most) * 100}%`, animationDelay: `${i * 40}ms` }} />
                </i>
                <b>{lakh(h.amount)}</b>
              </button>
            </li>
          ))}
        </ul>
        <div className={s.sheet} key={head.title}>
          <h3>{head.title}</h3>
          <div className={s.lines2} role="group" aria-label="Largest items">
            {head.items.map((x, i) => (
              <button key={x.name} type="button" aria-pressed={x === item} onClick={() => setLine(i)}>
                <span>{x.name.length > 92 ? `${x.name.split(":")[0]}` : x.name}</span>
                <b>{rupees(x.amount)}</b>
              </button>
            ))}
          </div>
          <div className={s.working} key={item.name}>
            <p className={s.qty}>
              {item.qty.toLocaleString("en-IN", { maximumFractionDigits: 1 })} <small>{UNIT[item.unit] ?? item.unit}</small>
            </p>
            <p>{item.formula}</p>
            <dl>
              {item.inputs.map(([n, v, u]) => (
                <div key={String(n)}>
                  <dt>{n}</dt>
                  <dd>
                    {Number(v).toLocaleString("en-IN", { maximumFractionDigits: 2 })} {u}
                  </dd>
                </div>
              ))}
            </dl>
          </div>
        </div>
      </div>
      <p className={s.small}>Calculated for a sample four-storey building in Pune, 398.6 m² built-up, with sample rates. Work heads add up to ₹96.6 lakh; GST, transport and contingency make the total.</p>
    </section>
  );
}
