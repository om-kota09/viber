"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import styles from "../ui.module.css";
import { ViberMark } from "./ViberMark";

interface NavLink {
  href: string;
  label: string;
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
// music. Add a page to a group when it exists.
const EXPLORE: NavGroup = {
  id: "explore",
  label: null,
  links: [{ href: "/explore", label: "Explore", hint: "Tap a ready-made mood or genre, no typing" }],
};

const MAKE_PLAYLIST: NavGroup = {
  id: "make",
  label: "Make a playlist from",
  links: [
    { href: "/vibe", label: "A mood", hint: "Describe a feeling, get songs for it" },
    { href: "/songs", label: "Songs", hint: "Pick songs you love, get more like them" },
    { href: "/artists", label: "Artists", hint: "Pick artists you love, get them and similar artists" },
    { href: "/genres", label: "A genre", hint: "Pick a genre, get what's big in it" },
  ],
};

const YOUR_MUSIC: NavGroup = {
  id: "yours",
  label: "Your music",
  links: [
    { href: "/liked", label: "Liked songs", hint: "Every song you pressed 👍 Like on" },
    { href: "/saved", label: "Saved playlists", hint: "Playlists you saved" },
  ],
};

export default function SiteNav() {
  const pathname = usePathname();

  function renderGroup(group: NavGroup) {
    const labelId = group.label ? `nav-${group.id}` : undefined;
    return (
      <div className={styles.navGroup}>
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
                {link.label}
              </Link>
            </li>
          ))}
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
        {renderGroup(YOUR_MUSIC)}
      </div>
      <div className={styles.navRow}>
        {renderGroup(EXPLORE)}
        {renderGroup(MAKE_PLAYLIST)}
      </div>
    </nav>
  );
}
