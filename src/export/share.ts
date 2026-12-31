/**
 * The seam for share links, which don't exist yet: the free product stays on the device. A
 * provider would store the same .planvista file that Export makes and give back an address.
 * Nothing may be uploaded unless the person asks for it.
 */
export interface ShareProvider {
  publish(file: Blob, name: string): Promise<{ url: string }>;
  fetch(url: string): Promise<Blob>;
}

/** No provider is configured, so the app offers no share links. */
export const shareProvider: ShareProvider | null = null;
