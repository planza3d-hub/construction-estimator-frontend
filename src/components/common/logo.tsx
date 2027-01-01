import Image from "next/image";
import { APP_NAME, cn } from "@/lib/utils";

// Outlines from the brand master. Inherit ink or white from the host
// surface, including the public header as it moves from a photo to paper.
export function OutlineLogo({ compact = false, className }: { compact?: boolean; className?: string }) {
  const custom = APP_NAME !== "Planza3D";
  const mark = compact || custom;
  const art = (
    <svg viewBox={mark ? "38 116 544 544" : "62 116 2048 544"} role="img" aria-label={APP_NAME}
      className={cn("shrink-0", mark ? "size-9" : "w-40", !custom && className)} fill="currentColor" fillRule="evenodd">
      <path d="M98 271L329 190L521 253V406L313 520H210V619L191 629L98 578ZM207 379V468L433 364L420 320L329 315Z"/>
      <path fill="#F7CE51" d="M98 271L329 147L521 253L433 295V364L329 315V242L190 317Z"/>
      <path fill="#14181C" opacity=".05" d="M329 242L433 295V364L329 315Z"/>
      {!mark && <g>
        <path d="M591 244H704C761 244 797 277 797 332C797 384 760 421 702 421H658V506H591ZM656 299V363H693C715 363 727 352 727 331C727 311 714 299 692 299Z"/>
        <path d="M810 244H873V506H810Z"/>
        <path d="M895 330C913 313 945 304 975 304C1038 304 1072 330 1072 388V506H1012L1009 483C996 499 977 508 953 508C911 508 884 484 884 445C884 404 916 379 974 379H1005C1004 362 990 353 969 353C951 353 932 359 915 369ZM1006 418H980C959 418 949 426 949 439C949 451 959 458 973 458C993 458 1006 447 1006 430Z"/>
        <path d="M1087 308H1145L1148 329C1162 313 1179 304 1205 304C1248 304 1274 328 1274 373V506H1209V392C1209 373 1199 362 1181 362C1163 362 1152 374 1152 393V506H1087Z"/>
        <path d="M1288 307H1450V352L1369 451H1449V506H1287V459L1368 358H1288Z"/>
        <g transform="translate(572)"><path d="M895 330C913 313 945 304 975 304C1038 304 1072 330 1072 388V506H1012L1009 483C996 499 977 508 953 508C911 508 884 484 884 445C884 404 916 379 974 379H1005C1004 362 990 353 969 353C951 353 932 359 915 369ZM1006 418H980C959 418 949 426 949 439C949 451 959 458 973 458C993 458 1006 447 1006 430Z"/></g>
        <path d="M1656 245H1826V300L1774 346C1814 354 1837 379 1837 419C1837 472 1798 508 1736 508C1696 508 1669 495 1650 474L1676 428C1695 441 1713 448 1733 448C1756 448 1769 437 1769 419C1769 398 1753 388 1725 388H1695L1687 353L1747 299H1656Z"/>
        <path d="M1850 245H1941C2023 245 2075 299 2075 376C2075 453 2020 507 1941 507H1850ZM1914 303V445H1938C1979 445 2004 417 2004 375C2004 332 1979 303 1938 303Z"/>
      </g>}
    </svg>
  );
  return custom && !compact ? <span className={cn("flex min-w-0 items-center gap-2 font-display text-lg font-bold", className)}>{art}<span aria-hidden className="truncate">{APP_NAME}</span></span> : art;
}

// The sidebar uses the dimensional artwork on its permanent ink background.
// Use the outline version when a foreground animates between ink and paper.
export function Logo({ compact = false, className, tone = "dark" }: { compact?: boolean; className?: string; tone?: "light" | "dark" }) {
  if (APP_NAME !== "Planza3D") return <OutlineLogo compact={compact} className={className} />;
  return <Image
    src={`/brand/${compact ? "p" : "planza3d"}-${tone}.png`}
    alt={APP_NAME} width={compact ? 72 : 420} height={compact ? 89 : 112}
    className={cn("h-auto shrink-0", compact ? "w-8" : "w-40", className)}
    loading="eager"
  />;
}
