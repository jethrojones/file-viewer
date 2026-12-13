import { defineConfig } from 'vitest/config';

// Resolve `./main` to main.ts, not to the esbuild bundle main.js that `npm run build` leaves next to it.
export default defineConfig({
    resolve: {
        extensions: ['.ts', '.mjs', '.js', '.json']
    }
});
