/**
 * Mock API switch.
 * - `npm run dev`        → mocks when VITE_USE_MOCKS=true (local development)
 * - `npm run build:demo` → mocks ON (hosted demo with sample data, for checking only)
 * - `npm run build`      → mocks never included (production, real API)
 * Vite replaces DEV and MODE at build time, so a production build drops the mock code completely.
 */
export const IS_DEMO = import.meta.env.MODE === "demo";
export const USE_MOCKS = (import.meta.env.DEV || IS_DEMO) && import.meta.env.VITE_USE_MOCKS === "true";
