import { z } from "zod";

export const latSchema = z.coerce.number().min(-90).max(90);
export const lonSchema = z.coerce.number().min(-180).max(180);
export const coords = z.object({ lat: latSchema, lon: lonSchema });

/** Rounds to about 1 km so nearby requests share a cache entry; the models are coarser than that anyway. */
export const snap = (v: number) => Math.round(v * 100) / 100;

export const params = (req: Request) => Object.fromEntries(new URL(req.url).searchParams);
