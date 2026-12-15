/** Awali path internal dengan `base` Astro (mis. /ascendant-landing). */
export const withBase = (path: string): string =>
  import.meta.env.BASE_URL.replace(/\/$/, '') + path;
