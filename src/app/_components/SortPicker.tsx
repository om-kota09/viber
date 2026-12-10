"use client";

import { useId } from "react";
import { isOrder } from "@/lib/librarySort";
import styles from "../ui.module.css";

/** A labelled "Sort by" menu for a list of liked songs or saved playlists. */
export default function SortPicker<K extends string>({
  orders,
  value,
  onChange,
}: {
  orders: Record<K, string>;
  value: K;
  onChange: (order: K) => void;
}) {
  const id = useId();
  return (
    <span className={styles.sortPicker}>
      <label htmlFor={id}>Sort by</label>
      <select
        id={id}
        className={styles.input}
        value={value}
        onChange={(event) => {
          if (isOrder(orders, event.target.value)) onChange(event.target.value);
        }}
      >
        {(Object.entries(orders) as [K, string][]).map(([key, label]) => (
          <option key={key} value={key}>
            {label}
          </option>
        ))}
      </select>
    </span>
  );
}
