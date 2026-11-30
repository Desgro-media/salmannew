import { z } from "zod";

export const signupSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z
    .string()
    .min(8, "Password must be at least 8 characters.")
    .max(200, "Password must be at most 200 characters."),
  fullName: z.string().trim().min(1).max(100),
});

export const loginSchema = z.object({
  email: z.string().trim().toLowerCase().max(254).email(),
  password: z.string().min(1).max(200),
});
