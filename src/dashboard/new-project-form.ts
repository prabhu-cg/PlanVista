import { z } from 'zod';
import { projectNameSchema } from '@/shared/models/schema';

const whole = (min: number, max: number, message: string) =>
  z.coerce.number(message).int(message).min(min, message).max(max, message);

export const newProjectForm = z.object({
  name: projectNameSchema,
  // Only asked for when the plan stacks; otherwise the plan decides.
  floorCount: whole(1, 10, 'Enter a whole number from 1 to 10.').default(1),
  ceilingHeight: z.coerce
    .number('Enter a height from 2 to 6 m.')
    .min(2, 'Enter a height from 2 to 6 m.')
    .max(6, 'Enter a height from 2 to 6 m.'),
  template: z.string().default(''),
});
