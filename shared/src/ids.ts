import { z } from "zod";
import "./locale";

/** IDs de slide, actividad y opción. */
export const idSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{1,64}$/, "id inválido: use 1–64 caracteres A-Z, a-z, 0-9, _ o -");

/** Identificador de idempotencia de cada comando. */
export const requestIdSchema = z
  .string()
  .regex(/^[A-Za-z0-9_-]{8,64}$/, "requestId inválido: use 8–64 caracteres A-Z, a-z, 0-9, _ o -");
