/**
 * Viber's mark: a bold "V", drawn as a shape so it stays thick at every size. White on the app
 * icon; the site's menu passes "currentColor" so the mark takes its colour from CSS. Kept apart
 * from appIcon.tsx so the menu doesn't pull the server-side image code into the browser.
 */
export function ViberMark({ size, color = "white" }: { size: number; color?: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 100 100">
      <path
        d="M18 20 L50 82 L82 20"
        fill="none"
        stroke={color}
        strokeWidth="20"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
