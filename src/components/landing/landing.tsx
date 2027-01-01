import Image from "next/image";
import Link from "next/link";
import { ArrowRight, ArrowUp, Plus } from "lucide-react";
import { OutlineLogo } from "../common/logo";
import { BRAND } from "../welcome/brand";
import { Enter } from "../welcome/enter";
import { PHOTOS } from "../welcome/photos";
import { Intro } from "./intro";
import { Rooms } from "./rooms";
import s from "./landing.module.css";

const stages = [
  ["01-drawing", "Plan", "Set your plot dimensions, room sizes and number of floors."],
  ["02-priced", "Estimate", "Check material quantities and price the work at local rates."],
  ["03-agreed", "Approve", "Review the design and agree on the scope with your client."],
  ["04-on-site", "Build", "Track site progress, changes and contractor payments."],
  ["05-handed-over", "Hand over", "Complete quality checks and share the handover report."],
];

const questions = [
  ["Who is it for?", "Architects, designers, estimators and builders can work from the same project. Homeowners can review the design, follow progress and see changes shared by their team."],
  ["Can I start without a drawing?", "Yes. In Plan maker, enter your plot size, the number of floors and the rooms you need. Compare the suggested layouts and choose one to develop further."],
  ["Which floor plan files can I import?", "Upload DWG, DXF or PDF drawings. You can also trace a scan, check the scale and edit walls, doors and windows before viewing the home in 3D."],
  ["How are construction costs calculated?", "The plan supplies measurements for a bill of quantities (BOQ). Your material and labour rates, specifications and allowances determine the estimate. Update the rates for your city and compare revisions before agreeing on a budget."],
  ["Can I show a design to a client?", "Walk through the model together in a browser, save 4K views or share an estimate in Excel or PDF. A customer link lets you share selected project updates."],
  ["Do I need an account or a desktop app?", "You can explore the public tour and sample estimate without signing in. To create or save projects, sign in with your workspace account. If you need access, ask your workspace administrator. The design tools run in your browser."],
];

function Workflow() {
  return (
    <section id="workflow" className={s.workflow}>
      <div className={s.width}>
        <p className={s.kicker}>How it works</p>
        <h2>From drawing to keys.</h2>
        <ol>
          {stages.map(([file, title, text], i) => (
            <li key={file}>
              <div>
                <Image src={`/brand/stages/${file}.png`} alt="" width={260} height={215} sizes="(max-width: 700px) 125px, 16vw" />
                {i !== stages.length - 1 && <ArrowRight aria-hidden />}
              </div>
              <h3><span>0{i + 1}</span>{title}</h3>
              <p>{text}</p>
            </li>
          ))}
        </ol>
      </div>
    </section>
  );
}

function Questions() {
  return (
    <section id="faq" className={s.faq}>
      <div className={s.width}>
        <div>
          <p className={s.kicker}>FAQ</p>
          <h2>Common questions.</h2>
        </div>
        <div>
          {questions.map(([q, a]) => (
            <details key={q} name="faq">
              <summary>{q}<Plus aria-hidden /></summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </div>
    </section>
  );
}

const credits = [PHOTOS.living, PHOTOS.kitchen, PHOTOS.bedroom, PHOTOS.dining, PHOTOS.bath, PHOTOS.frame, PHOTOS.marble];
function Footer() {
  return (
    <footer className={s.footer}>
      <div className={s.width}>
        <div className={s.cta}>
          <div>
            <p className={s.kicker}>Get started</p>
            <h2>Bring your plan to life.</h2>
            <Link className={s.primary} href="/planner">Start designing <ArrowRight size={20} aria-hidden /></Link>
          </div>
          <div aria-hidden>
            <Image src="/brand/mockup/notebook.png" width={460} height={387} sizes="(max-width: 700px) 0px, 32vw" alt="" />
            <Image src="/brand/mockup/pencil.png" width={62} height={869} sizes="80px" alt="" />
          </div>
        </div>
        <div className={s.footRow}>
          <a href="#top" aria-label={`${BRAND} home`} className={s.logo}><OutlineLogo /></a>
          <nav aria-label="Footer">
            <a href="#features">Product</a>
            <a href="/showcase">Take a tour</a>
            <a href="/showcase#boq">Sample estimate</a>
            <a href="#faq">FAQ</a>
            <Enter />
          </nav>
          <a href="#top" className={s.up} aria-label="Back to top"><ArrowUp size={18} /></a>
        </div>
        <div className={s.finePrint}>
          <span>© {BRAND}</span>
          <details>
            <summary>Illustrations &amp; photo credits</summary>
            <p>The courtyard illustration and reference photography show design ideas. They are separate from the in-app 3D views. Photos from Unsplash by{" "}
              {credits.map(({ page, by }, i) => <span key={page}>{i > 0 && ", "}<a href={`https://unsplash.com/photos/${page}`}>{by}</a></span>)}.
            </p>
          </details>
        </div>
      </div>
    </footer>
  );
}

export function Landing() {
  return (
    <div className={s.page}>
      <a href="#headline" className={s.skip}>Skip to content</a>
      <main>
        <Intro />
        <Workflow />
        <Rooms />
        <Questions />
      </main>
      <Footer />
    </div>
  );
}
