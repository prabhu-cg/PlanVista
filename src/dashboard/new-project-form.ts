import { z } from 'zod';
import { projectNameSchema } from '@/shared/models/schema';

const whole = (min: number, max: number, message: string) =>
  z.coerce.number(message).int(message).min(min, message).max(max, message);

export const newProjectForm = z.object({
  name: projectNameSchema,
  floorCount: whole(1, 10, 'Enter a whole number from 1 to 10.'),
  ceilingHeight: whole(2000, 6000, 'Enter a height from 2000 to 6000 mm.'),
});
