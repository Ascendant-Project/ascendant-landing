import { defineCollection } from 'astro:content';
import { glob } from 'astro/loaders';
import { z } from 'astro/zod';

/** Isi bab: src/content/bab/<volume>/<bab>.md (judul & urutan diatur di src/data/volumes.ts). */
const bab = defineCollection({
  loader: glob({ pattern: '**/*.md', base: './src/content/bab' }),
  schema: z.object({}),
});

export const collections = { bab };
