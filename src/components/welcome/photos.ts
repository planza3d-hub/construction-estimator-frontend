// Pictures for the public page, all from Unsplash (free licence, commercial use
// allowed). They show architecture and interiors, never our own output.
// Files: public/welcome/4k/<name>-<width>.webp; a changed picture needs a new folder, browsers keep the old one; the original is unsplash.com/photos/<page>.
export type Box = [x0: number, y0: number, x1: number, y1: number];
export type Photo = { name: string; w: number; h: number; alt: string; by: string; page: string };

const photo = (name: string, w: number, h: number, by: string, page: string, alt: string): Photo => ({ name, w, h, alt, by, page });

export const PHOTOS = {
  villa: photo("villa", 7952, 5304, "retratoinmobiliario", "_ELoYrhi3ao", "Modern house at night with a lit swimming pool, a terrace and glass doors onto the living room"),
  living: photo("living", 5500, 3500, "mrkheu", "9if4MIUhYl8", "Living room with a curved white sofa, fluted wall panels and morning light"),
  dining: photo("dining", 6170, 3085, "rebecca_luckyducks", "fE3kcMhB1oc", "Dining room with a long oak table, open to a garden and a pool"),
  kitchen: photo("kitchen", 4800, 3120, "homemakersinterior", "euo4u0dk2YE", "Kitchen in walnut and cream with a lit marble wall and marble floor"),
  bedroom: photo("bedroom", 3840, 2160, "mrkheu", "H2NpsZJe2IA", "Bedroom in grey and walnut with a round mirror over the headboard"),
  bath: photo("bath", 5760, 3836, "poojanclicks", "q-LqibnwN8Y", "Bathroom with patterned tiles, arched mirrors and a tub behind glass"),
  pool: photo("pool", 5758, 3839, "cesarimagestate", "Sz70Y1kzvO0", "House beside a lit swimming pool under a deep blue evening sky"),
  taupe: photo("taupe", 3840, 2880, "poojanclicks", "XWRW66qiRp8", "Lounge with a curved cream sofa in front of walnut panels"),
  mauve: photo("mauve", 4000, 2500, "nakshabanwao", "nAFuA8t5K9Y", "Lounge with a tan leather corner sofa and lit botanical wall panels"),
  noir: photo("noir", 6000, 4000, "hypvisual", "gBqNmxSxnAM", "Living room around a black marble fireplace wall"),
  concrete: photo("concrete", 5000, 3000, "mrkheu", "kUNmgV9VNic", "Lounge with bare plaster walls, a tufted white sofa and a round chair"),
  marble: photo("marble", 6944, 3594, "spl_interiors", "oaITdLL7bD4", "Indian living room with a bookmatched marble wall and a carved pooja screen"),
  frame: photo("frame", 5784, 3856, "designhills", "hfI0pr6g4yw", "Concrete building under construction behind scaffolding"),
  terrace: photo("terrace", 3840, 2160, "salmansaqib", "4iEuIV8_84k", "Villa with glowing windows around a pool at night"),
  stair: photo("stair", 9504, 6336, "declansun", "aW5DB2T4r4o", "Looking down a spiral staircase"),
} satisfies Record<string, Photo>;

const WIDTHS = [960, 1600, 2560, 3840] as const;
const set = (name: string) => ({ src: `/welcome/4k/${name}-1600.webp`, srcSet: WIDTHS.map((w) => `/welcome/4k/${name}-${w}.webp ${w}w`).join(", ") });
export const src = (p: Photo, w: (typeof WIDTHS)[number]) => `/welcome/4k/${p.name}-${w}.webp`;
export const sizes = (p: Photo) => set(p.name);
/** The same picture as white lines on ink; made beforehand, only for the ones that need it. */
export const lines = (p: Photo) => set(`${p.name}-line`);
