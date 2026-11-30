import { z } from "zod";

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(1000, "Password must be at most 1000 characters."),
  fullName: z.string().trim().min(1).max(200),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  // Higher than at signup, so no password that was ever accepted is refused.
  password: z.string().min(1).max(4096),
});
