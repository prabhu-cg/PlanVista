import { z } from 'zod';

const env = z
  .object({
    VITE_APP_NAME: z.string().min(1).default('PlanVista'),
    VITE_LOG_LEVEL: z.enum(['debug', 'error']).default('error'),
  })
  .parse(import.meta.env);

export const config = {
  appName: env.VITE_APP_NAME,
  logLevel: env.VITE_LOG_LEVEL,
  isDevelopment: import.meta.env.DEV,
} as const;
