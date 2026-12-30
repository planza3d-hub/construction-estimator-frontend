// Where a design language comes from, and what it is made of.
import type { CountryCode } from "./types";

export interface Country {
  code: CountryCode;
  name: string;
  /** Capital of its design scene; the pin on the globe. */
  city: string;
  lat: number;
  lon: number;
  signature: string;
  /** Four colours that say it without words. */
  colours: [string, string, string, string];
  materials: string[];
}

export const COUNTRIES: Country[] = [
  { code: "IT", name: "Italy", city: "Milan", lat: 45.5, lon: 9.2, signature: "Furniture-like kitchens, one stone from worktop to wall, hidden light", colours: ["#7b5438", "#ece4d6", "#c9b596", "#3a2c24"], materials: ["walnut", "marble", "travertine"] },
  { code: "IN", name: "India", city: "Mumbai", lat: 19.1, lon: 72.9, signature: "Teak, brass and jaali beside clean modern storage", colours: ["#8a4f2a", "#d2a03c", "#6f7a4a", "#f1e6d2"], materials: ["teak", "brass", "stone"] },
  { code: "JP", name: "Japan", city: "Kyoto", lat: 35, lon: 135.8, signature: "Pale wood, low furniture, plaster and empty space", colours: ["#c9a77c", "#ebe5da", "#8c9279", "#3b3a37"], materials: ["oak", "limewash", "stone"] },
  { code: "DK", name: "Denmark", city: "Copenhagen", lat: 55.7, lon: 12.6, signature: "Oiled oak, wool and soft curves for long evenings", colours: ["#d7b98e", "#f3ead2", "#e3c86f", "#5c6b73"], materials: ["oak", "boucle", "cane"] },
  { code: "GB", name: "United Kingdom", city: "London", lat: 51.5, lon: -0.1, signature: "Framed cabinets, brass and a room drenched in one deep colour", colours: ["#8f9c85", "#5a1f2b", "#b8935a", "#f3efe6"], materials: ["oak", "brass", "tile"] },
  { code: "FR", name: "France", city: "Paris", lat: 48.9, lon: 2.4, signature: "Mouldings, herringbone floors and one bold velvet piece", colours: ["#6b2532", "#e8d0c8", "#a27c55", "#f1ece3"], materials: ["velvet", "marble", "oak"] },
  { code: "US", name: "United States", city: "Los Angeles", lat: 34, lon: -118.2, signature: "Mid-century walnut, leather and big open kitchens", colours: ["#6b452b", "#85ced1", "#a5673f", "#e9e1d4"], materials: ["walnut", "concrete", "brass"] },
  { code: "AE", name: "United Arab Emirates", city: "Dubai", lat: 25.2, lon: 55.3, signature: "Black marble, brass and lines of light, on a grand scale", colours: ["#2f2f31", "#b5853f", "#dedbd6", "#4a3426"], materials: ["marble", "brass", "velvet"] },
  { code: "MA", name: "Morocco", city: "Marrakech", lat: 31.6, lon: -8, signature: "Clay walls, arches and hand-glazed tiles", colours: ["#b9694a", "#e3c9a8", "#2f6f73", "#7a4a2f"], materials: ["limewash", "tile", "brass"] },
  { code: "MX", name: "Mexico", city: "Mexico City", lat: 19.4, lon: -99.1, signature: "Sunbaked terracotta, blush walls and heavy timber", colours: ["#b4583a", "#e2a48c", "#f0dfc4", "#7c4a2d"], materials: ["tile", "travertine", "teak"] },
  { code: "BR", name: "Brazil", city: "São Paulo", lat: -23.5, lon: -46.6, signature: "Raw concrete, tropical wood and a garden brought inside", colours: ["#a9a59d", "#8a5630", "#2f5a41", "#c98a4c"], materials: ["concrete", "teak", "cane"] },
  { code: "AU", name: "Australia", city: "Sydney", lat: -33.9, lon: 151.2, signature: "Coastal light, stone, pale timber and sea colours", colours: ["#9ccfce", "#e9dfcd", "#b8a385", "#7d8f86"], materials: ["stone", "oak", "cane"] },
];

export const countryOf = (code: string) => COUNTRIES.find((c) => c.code === code)!;
