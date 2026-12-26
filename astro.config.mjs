// @ts-check
import { defineConfig } from 'astro/config';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  site: 'https://ascendant.ayubigroup.asia',
  devToolbar: { enabled: false },
  vite: {
    plugins: [tailwindcss()],
  },
});
