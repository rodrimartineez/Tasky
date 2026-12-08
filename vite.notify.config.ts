import { defineConfig } from "vite";

// Empaqueta los avisos (src/notify/edge.ts + core/ + dependencias) en un único módulo ES
// que importa la Edge Function de Supabase (supabase/functions/tasky-notify/index.ts).
export default defineConfig({
  build: {
    lib: { entry: "src/notify/edge.ts", formats: ["es"], fileName: () => "notify.js" },
    outDir: "supabase/functions/tasky-notify/dist",
    emptyOutDir: true,
    target: "es2022",
    minify: false,
    copyPublicDir: false,
  },
});
