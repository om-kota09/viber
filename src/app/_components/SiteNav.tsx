"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../ui.module.css";
import SyncNavItem from "./SyncNavItem";
import { ViberMark } from "./ViberMark";

interface NavLink {
  href: string;
  label: string;
  /** Words after the label that phones leave out to save room; screen readers still read them. */
  labelEnd?: string;
  /** Shown on hover: what this page does, in one line. */
  hint: string;
}

interface NavGroup {
  id: string;
  /** Says what the links have in common, so a first-time visitor needn't click to find out. */
  label: string | null;
  links: NavLink[];
}

// Every page of the site. The bottom row makes playlists; the top row holds your own
// music. Add a page to a group when it exists. On phones Explore moves up beside Liked and
// Saved, so the menu takes three rows instead of four.
const EXPLORE: NavGroup = {
  id: "explore",
  label: null,
  links: [{ href: "/explore", label: "Explore", hint: "Tap a ready-made vibe or genre, no typing" }],
};

const MAKE_PLAYLIST: NavGroup = {
  id: "make",
  label: "Make a playlist from",
  links: [
    { href: "/vibe", label: "A vibe", hint: "Describe a feeling, get songs for it" },
    { href: "/songs", label: "Songs", hint: "Pick songs you love, get more like them" },
    { href: "/artists", label: "Artists", hint: "Pick artists you love, get them and similar artists" },
    { href: "/genres", label: "A genre", hint: "Pick a genre, get what's big in it" },
  ],
};

const YOUR_MUSIC: NavGroup = {
  id: "yours",
  label: "Your music",
  links: [
    { href: "/liked", label: "Liked", labelEnd: " songs", hint: "Every song you pressed Like on" },
    { href: "/saved", label: "Saved", labelEnd: " playlists", hint: "Playlists you saved" },
  ],
};

export default function SiteNav() {
  const pathname = usePathname();

  function renderGroup(group: NavGroup, className?: string) {
    const labelId = group.label ? `nav-${group.id}` : undefined;
    return (
      <div className={className ? `${styles.navGroup} ${className}` : styles.navGroup}>
        {group.label && (
          <span className={styles.navGroupLabel} id={labelId}>
            {group.label}:
          </span>
        )}
        <ul className={styles.navLinks} aria-labelledby={labelId}>
          {group.links.map((link) => (
            <li key={link.href}>
              <Link
                href={link.href}
                className={styles.navLink}
                title={link.hint}
                aria-current={pathname === link.href ? "page" : undefined}
              >
                {/* One run of text, so the space before the phone-hidden words isn't dropped. */}
                <span>
                  {link.label}
                  {link.labelEnd && <span className={styles.wideOnly}>{link.labelEnd}</span>}
                </span>
              </Link>
            </li>
          ))}
          {group.id === YOUR_MUSIC.id && <SyncNavItem />}
        </ul>
      </div>
    );
  }

  // data-tour: the tutorial lights up the whole menu in its "Everything else" step.
  return (
    <nav className={styles.nav} aria-label="Main" data-tour="nav">
      <div className={styles.navRow}>
        <Link href="/" className={styles.brand}>
          <span className={styles.brandMark} aria-hidden="true">
            <ViberMark size={18} color="currentColor" />
          </span>
          Viber
        </Link>
        <div className={styles.navGroup}>
          {renderGroup(EXPLORE, styles.phoneOnly)}
          {renderGroup(YOUR_MUSIC)}
        </div>
      </div>
      <div className={styles.navRow}>
        {renderGroup(EXPLORE, styles.notOnPhones)}
        {renderGroup(MAKE_PLAYLIST)}
      </div>
    </nav>
  );
}
