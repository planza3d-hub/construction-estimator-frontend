"use client";

import { useEffect, useRef, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUpRight, ChevronDown, Menu, Moon, Play, Sun, X } from "lucide-react";
import { OutlineLogo } from "../common/logo";
import { BRAND } from "../welcome/brand";
import { Enter } from "../welcome/enter";
import { FeatureIcon, Features, FEATURES } from "./features";
import { Rooms } from "./rooms";
import s from "./landing.module.css";

function Header({ select }: { select: (id: string) => void }) {
  const [mobile, setMobile] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const header = useRef<HTMLElement>(null);
  const toggle = useRef<HTMLButtonElement>(null);
  const features = useRef<HTMLButtonElement>(null);
  function close() {
    setMobile(false);
    setExpanded(false);
  }
  useEffect(() => {
    if (!mobile && !expanded) return;
    const outside = (e: PointerEvent) => {
      if (!header.current?.contains(e.target as Node)) close();
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [mobile, expanded]);

  return (
    <header ref={header} className={s.header} onBlur={e => {
      if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) close();
    }} onKeyDown={e => {
      if (e.key !== "Escape") return;
      if (expanded) {
        setExpanded(false);
        features.current?.focus();
      } else if (mobile) {
        close();
        toggle.current?.focus();
      }
    }}>
      <div className={`${s.width} ${s.headerInner}`}>
        <a className={s.logo} href="#top" aria-label={`${BRAND} home`} onClick={close}><OutlineLogo /></a>
        <button type="button" ref={toggle} className={s.menu} aria-label={mobile ? "Close menu" : "Open menu"}
          onClick={e => { e.currentTarget.focus(); if (mobile) close(); else setMobile(true); }} aria-expanded={mobile} aria-controls="main-nav">
          {mobile ? <X /> : <Menu />}
        </button>
        <nav className={s.nav} id="main-nav" aria-label="Main" data-open={mobile}>
          <div className={s.drop} onBlur={e => {
            if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setExpanded(false);
          }}>
            <button type="button" ref={features} aria-expanded={expanded} aria-controls="tools"
              onClick={e => { e.currentTarget.focus(); setExpanded(!expanded); }}>Product <ChevronDown size={16} aria-hidden /></button>
            <div id="tools" hidden={!expanded}>
              {FEATURES.map(item => <a key={item.id} href="#features" onClick={() => { select(item.id); close(); }}>
                <FeatureIcon id={item.id} />{item.name}
              </a>)}
            </div>
          </div>
          <a href="#workflow" onClick={close}>How it works</a>
          <a href="#inspiration" onClick={close}>Inspiration</a>
          <a href="#faq" onClick={close}>FAQ</a>
          <Enter className={s.phoneSignIn} />
        </nav>
        <div className={s.actions}>
          <Enter className={s.signIn} />
          <Link className={s.getStarted} href="/login?next=%2Fprojects%3Fnew%3D1">Get started <ArrowUpRight size={18} aria-hidden /></Link>
        </div>
      </div>
    </header>
  );
}

function House({ night, change }: { night: boolean; change: (night: boolean) => void }) {
  return (
    <div className={s.artwork}>
      <div className={s.model}>
        <div className={s.drafting} aria-hidden />
        <div className={s.house}>
          <Image className={s.houseDay} src="/brand/hero/courtyard-day.png" width={1657} height={923}
            sizes="(max-width: 800px) 94vw, (min-width: 1650px) 900px, 56vw" loading="eager" fetchPriority="high"
            alt="Cutaway illustration of a courtyard home with a terracotta veranda, open living spaces and a garden" />
          <Image className={s.houseNight} src="/brand/hero/courtyard-night.png" width={1662} height={934}
            sizes="(max-width: 800px) 94vw, (min-width: 1650px) 900px, 56vw" fetchPriority="low" alt="" />
          <Rooms hotspots />
        </div>
      </div>
      <div className={s.time} role="group" aria-label="House lighting">
        <button type="button" onClick={() => change(false)} aria-pressed={!night}><Sun size={17} aria-hidden />Day</button>
        <button type="button" onClick={() => change(true)} aria-pressed={night}><Moon size={16} aria-hidden />Night</button>
      </div>
    </div>
  );
}

export function Intro() {
  const [night, setNight] = useState(false);
  const [active, select] = useState<string>(FEATURES[0].id);
  return (
    <>
      <div id="top" className={s.opening} data-night={night}>
        <Header select={select} />
        <section aria-labelledby="headline" className={s.hero}>
          <div className={`${s.width} ${s.heroInner}`}>
            <div className={s.copy}>
              <p className={s.kicker}>Home design &amp; estimation</p>
              <h1 tabIndex={-1} id="headline">See it before<br />you <span>build it.
                <svg viewBox="0 0 310 24" fill="currentColor" preserveAspectRatio="none" aria-hidden>
                  <path d="M2 16C73 2 214-5 305 10c6 1 6 4 0 4C213 6 112 10 10 23c-5 .6-12-5-8-7Z" />
                  <path d="M47 19C122 6 224 5 289 15c3 1 2 2-1 2C229 11 137 10 47 19Z" />
                </svg>
              </span></h1>
              <p className={s.lead}>Draw floor plans, walk through rooms in&nbsp;3D, and estimate construction costs using local rates.</p>
              <div className={s.buttons}>
                <Link className={s.primary} href="/planner">Start designing <ArrowRight size={20} aria-hidden /></Link>
                <a className={s.secondary} href="/showcase"><span><Play size={12} fill="currentColor" aria-hidden /></span>Take a tour</a>
              </div>
            </div>
            <House night={night} change={setNight} />
          </div>
        </section>
      </div>
      <Features active={active} select={select} />
    </>
  );
}
