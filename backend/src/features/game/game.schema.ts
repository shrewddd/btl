import { z } from "zod";

export const choiceSchema = z.enum(["accept", "reject"]);
