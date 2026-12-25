import { z } from "zod";
import { messageMaxLength } from "./chat.config";

export const choiceSchema = z.enum(["accept", "reject"]);

export const messageTextSchema = z
  .string()
  .trim()
  .regex(/[^\s\p{Cc}\p{Default_Ignorable_Code_Point}]/u)
  // Each code point takes at most two UTF-16 units. Bound the array before counting.
  .refine((text) => text.length <= messageMaxLength * 2 && [...text].length <= messageMaxLength);
