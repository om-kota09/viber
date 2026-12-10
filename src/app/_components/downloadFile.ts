"use client";

/** Hands the browser a file to save, as if a download link was pressed. Throws if it can't. */
export function downloadFile(name: string, text: string, type: string): void {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.append(link);
  link.click();
  link.remove();
  // Revoked a moment later, since some browsers start the download after click() returns.
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
