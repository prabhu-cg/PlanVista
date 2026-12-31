/** Single place where errors are logged. A later phase can forward these elsewhere. */
export function reportError(error: unknown, context: string): void {
  console.error(`[PlanVista] ${context}`, error);
}
