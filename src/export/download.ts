export function download(blob: Blob, filename: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(blob);
  link.download = filename;
  link.click();
  // Revoked later: some browsers start reading after the click returns.
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

/** A project name made safe for a file name on any system. */
export const fileName = (name: string, extension: string) =>
  `${name.replace(/[\\/:*?"<>|\p{Cc}]+/gu, ' ').trim() || 'PlanVista project'}.${extension}`;

/** Lets the browser paint and take input between the steps of a long job. */
export const breathe = () => new Promise<void>((resolve) => setTimeout(resolve));
