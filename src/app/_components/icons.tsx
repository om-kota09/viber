import type { ReactNode } from "react";
import styles from "../ui.module.css";

/**
 * Viber's one icon set: thin line drawings in the text's own colour, so they look the same on
 * every system and in both themes (emoji drew yellow thumbs and a red pin on some, a grey sliver
 * of a trash can on others). Always decorative: the button's words, or its aria-label, name it.
 * A pressed toggle fills its icon (see .icon in ui.module.css).
 */
function Icon({ children }: { children: ReactNode }) {
  return (
    <svg
      className={styles.icon}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
    >
      {children}
    </svg>
  );
}

const THUMB = (
  <>
    <path d="M7 10v11H4.5a1 1 0 0 1-1-1v-9a1 1 0 0 1 1-1z" />
    <path d="M7 10l3.6-6.3a1.6 1.6 0 0 1 3 .8V9h5a2 2 0 0 1 2 2.3l-1.3 7.9a2 2 0 0 1-2 1.8H7" />
  </>
);

export function ThumbUp() {
  return <Icon>{THUMB}</Icon>;
}

export function ThumbDown() {
  return (
    <Icon>
      <g transform="matrix(1 0 0 -1 0 24)">{THUMB}</g>
    </Icon>
  );
}

export function Heart() {
  return (
    <Icon>
      <path d="M12 20s-7.5-4.6-9-9.4A4.6 4.6 0 0 1 12 7a4.6 4.6 0 0 1 9 3.6c-1.5 4.8-9 9.4-9 9.4z" />
    </Icon>
  );
}

export function Trash() {
  return (
    <Icon>
      <path d="M4 7h16" />
      <path d="M9 7V4.5a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1V7" />
      <path d="M6 7l1 12.6a1.5 1.5 0 0 0 1.5 1.4h7a1.5 1.5 0 0 0 1.5-1.4L18 7" />
      <path d="M10 11v6" />
      <path d="M14 11v6" />
    </Icon>
  );
}

/** Swap this song for another: a circular arrow. */
export function Redo() {
  return (
    <Icon>
      <path d="M20 12a8 8 0 1 1-2.4-5.7" />
      <path d="M20 4v5h-5" />
    </Icon>
  );
}

export function Pin() {
  return (
    <Icon>
      <path d="M8.5 3.5h7" />
      <path d="M10 3.5v5.5l-3.5 4.5h11L14 9V3.5" />
      <path d="M12 13.5V21" />
    </Icon>
  );
}

export function Sparkle() {
  return (
    <Icon>
      <path d="M11 3.5l1.8 5.2 5.2 1.8-5.2 1.8L11 17.5l-1.8-5.2L4 10.5l5.2-1.8z" />
      <path d="M18.5 15.5v5" />
      <path d="M16 18h5" />
    </Icon>
  );
}

export function Headphones() {
  return (
    <Icon>
      <path d="M4 16v-4a8 8 0 0 1 16 0v4" />
      <path d="M4 15h3v6H5a1 1 0 0 1-1-1z" />
      <path d="M20 15h-3v6h2a1 1 0 0 0 1-1z" />
    </Icon>
  );
}

export function Shuffle() {
  return (
    <Icon>
      <path d="M3 17h3c4.5 0 6.5-10 11-10h3" />
      <path d="M17.5 4l3 3-3 3" />
      <path d="M3 7h3c1.6 0 2.8 1 3.8 2.4" />
      <path d="M14.2 14.6c1 1.4 2.2 2.4 3.8 2.4h2" />
      <path d="M17.5 14l3 3-3 3" />
    </Icon>
  );
}

export function Save() {
  return (
    <Icon>
      <path d="M4 5a1 1 0 0 1 1-1h11.5L20 7.5V19a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1z" />
      <path d="M8 4v4.5h7V4" />
      <path d="M7.5 20v-6h9v6" />
    </Icon>
  );
}

/** Share & export: an arrow leaving a tray. */
export function Share() {
  return (
    <Icon>
      <path d="M12 3v12" />
      <path d="M8 7l4-4 4 4" />
      <path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7" />
    </Icon>
  );
}

/** The pips are filled so they stay visible at text size. */
export function Dice() {
  return (
    <Icon>
      <rect x="3.5" y="3.5" width="17" height="17" rx="3" />
      <circle cx="8.5" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="8.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="8.5" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
      <circle cx="15.5" cy="15.5" r="1.2" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Play() {
  return (
    <Icon>
      <path d="M7.5 4.8v14.4a1 1 0 0 0 1.5.9l11.3-7.2a1 1 0 0 0 0-1.8L9 3.9a1 1 0 0 0-1.5.9z" />
    </Icon>
  );
}

export function Pause() {
  return (
    <Icon>
      <rect x="6" y="4.5" width="4" height="15" rx="1" />
      <rect x="14" y="4.5" width="4" height="15" rx="1" />
    </Icon>
  );
}

export function Stop() {
  return (
    <Icon>
      <rect x="5" y="5" width="14" height="14" rx="2" />
    </Icon>
  );
}

export function Prev() {
  return (
    <Icon>
      <path d="M5.5 5v14" />
      <path d="M18.5 5.8v12.4a1 1 0 0 1-1.6.8l-8.4-6.2a1 1 0 0 1 0-1.6l8.4-6.2a1 1 0 0 1 1.6.8z" />
    </Icon>
  );
}

export function Next() {
  return (
    <Icon>
      <path d="M18.5 5v14" />
      <path d="M5.5 5.8v12.4a1 1 0 0 0 1.6.8l8.4-6.2a1 1 0 0 0 0-1.6L7.1 5a1 1 0 0 0-1.6.8z" />
    </Icon>
  );
}

/** Closes or removes something: a full-size X. */
export function Close() {
  return (
    <Icon>
      <path d="M6 6l12 12" />
      <path d="M18 6L6 18" />
    </Icon>
  );
}

export function Link() {
  return (
    <Icon>
      <path d="M10 14a4 4 0 0 0 5.7 0l3.1-3.1a4 4 0 0 0-5.7-5.7l-1.2 1.2" />
      <path d="M14 10a4 4 0 0 0-5.7 0l-3.1 3.1a4 4 0 0 0 5.7 5.7l1.2-1.2" />
    </Icon>
  );
}

export function Clipboard() {
  return (
    <Icon>
      <path d="M8.5 4.5H7a1.5 1.5 0 0 0-1.5 1.5v13.5A1.5 1.5 0 0 0 7 21h10a1.5 1.5 0 0 0 1.5-1.5V6A1.5 1.5 0 0 0 17 4.5h-1.5" />
      <rect x="8.5" y="3" width="7" height="3.5" rx="1" />
      <path d="M9 11h6" />
      <path d="M9 15h4" />
    </Icon>
  );
}

export function Download() {
  return (
    <Icon>
      <path d="M12 3v12" />
      <path d="M7 10l5 5 5-5" />
      <path d="M5 21h14" />
    </Icon>
  );
}

/** Restore from a file: the download arrow pointing up. */
export function Upload() {
  return (
    <Icon>
      <path d="M12 16V4" />
      <path d="M7 9l5-5 5 5" />
      <path d="M5 21h14" />
    </Icon>
  );
}

/** More actions: three dots, filled so they stay visible at text size. */
export function More() {
  return (
    <Icon>
      <circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none" />
      <circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none" />
    </Icon>
  );
}

export function Clock() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M12 7.5V12l3 2" />
    </Icon>
  );
}

/** Left out on purpose (a skipped genre): an X a little smaller than Close's, big enough to read in a chip. */
export function Cross() {
  return (
    <Icon>
      <path d="M7 7l10 10" />
      <path d="M17 7L7 17" />
    </Icon>
  );
}

export function Pencil() {
  return (
    <Icon>
      <path d="M4 20l1-4.5L15.5 5a2.1 2.1 0 0 1 3 3L8 18.5z" />
      <path d="M13.5 7l3 3" />
    </Icon>
  );
}

export function MusicNote() {
  return (
    <Icon>
      <path d="M9 18V5.5l11-2V16" />
      <circle cx="6.5" cy="18" r="2.5" />
      <circle cx="17.5" cy="16" r="2.5" />
    </Icon>
  );
}

export function Mic() {
  return (
    <Icon>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11a6.5 6.5 0 0 0 13 0" />
      <path d="M12 17.5V21" />
    </Icon>
  );
}

export function Compass() {
  return (
    <Icon>
      <circle cx="12" cy="12" r="8.5" />
      <path d="M15.5 8.5l-2 5-5 2 2-5z" />
    </Icon>
  );
}

/** Send to…: a paper plane, for the phone's own share sheet. */
export function Send() {
  return (
    <Icon>
      <path d="M21 3L10 14" />
      <path d="M21 3l-6.5 18-4.5-7-7-4.5z" />
    </Icon>
  );
}

/** Share as image: a picture with a hill and a sun. */
export function Picture() {
  return (
    <Icon>
      <rect x="3.5" y="4.5" width="17" height="15" rx="2" />
      <circle cx="9" cy="10" r="1.75" />
      <path d="M20.5 16l-5-5-9.5 8.5" />
    </Icon>
  );
}
