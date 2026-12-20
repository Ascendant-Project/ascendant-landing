/** Gabungan daftar isi (volumes.ts) + file bab yang sudah ada (src/content/bab). Dipakai saat build. */
import { getCollection } from 'astro:content';
import { withBase } from '../lib/url';
import { VOLUMES, type Chapter, type Volume } from './volumes';
import type { StringKey } from '../i18n/strings';

export interface TocChapter extends Chapter {
  id: string; // "v1/bab-1" = id file Markdown
  href?: string; // ada hanya bila filenya sudah ditulis
  volume: Volume;
}

export const chapterLabelKey = (c: Chapter): StringKey =>
  c.label === 'epilogue' ? 'read.epilogue' : c.label === 'prologue' ? 'read.prologue' : 'read.chapter';

export async function getToc() {
  const files = new Set((await getCollection('bab')).map((e) => e.id));
  const volumes = VOLUMES.map((v) => ({
    ...v,
    chapters: v.chapters.map<TocChapter>((c) => {
      const id = `${v.slug}/${c.slug}`;
      return { ...c, id, volume: v, href: files.has(id) && !c.draft ? withBase(`/baca/${id}`) : undefined };
    }),
  }));
  /** Semua bab yang sudah terbit, berurutan lintas volume (untuk tombol sebelumnya/berikutnya). */
  const published = volumes.flatMap((v) => v.chapters.filter((c) => c.href));
  return { volumes, published };
}
