/** Colours copied from the approved design prototype. */
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        navy: { DEFAULT: "#111c33", 700: "#1a2844", 600: "#1c2a4a" },
        brand: { DEFAULT: "#4338ca", 500: "#4f46e5", 400: "#6366f1", 300: "#818cf8", 200: "#c7d2fe", 100: "#e0e7ff", 50: "#eef2ff", ink: "#312e81", deep: "#1e1b4b", text: "#3730a3" },
        page: "#f5f7fb",
        ink: "#1e2638",
        line: { DEFAULT: "#e3e7f0", soft: "#eef1f6", input: "#cfd6e4" },
        muted: "#64748b",
      },
      fontFamily: { sans: ["Inter", "system-ui", "-apple-system", "Segoe UI", "Arial", "sans-serif"] },
      fontSize: { base: ["14px", "1.45"] },
    },
  },
  plugins: [],
};
