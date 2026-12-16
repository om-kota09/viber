"use client";

/**
 * Hands the browser a file to save, as if a download link was pressed: text made into a file of
 * the given type, or a file already made (like Share as image's picture). Throws if it can't.
 */
export function downloadFile(name: string, contents: string | Blob, type = "text/plain"): void {
  const file = typeof contents === "string" ? new Blob([contents], { type }) : contents;
  const url = URL.createObjectURL(file);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoked a moment later, since some browsers start the download after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
