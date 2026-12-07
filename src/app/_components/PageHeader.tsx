import type { ReactNode } from "react";
import styles from "../ui.module.css";

export default function PageHeader({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className={styles.header}>
      <h1 className={styles.headline}>{title}</h1>
      <p className={styles.lede}>{children}</p>
    </header>
  );
}
