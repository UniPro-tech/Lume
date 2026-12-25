import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import { tanstackStart } from "@tanstack/react-start/plugin/vite";
import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
	plugins: [tailwindcss(), tanstackStart(), react()],
	resolve: {
		alias: {
			"@": path.resolve(__dirname, "./src"),
		},
	},
	server: {
		watch: { usePolling: true, interval: 400 },
	},
	test: {
		coverage: {
			// you can include other reporters, but 'json-summary' is required, json is recommended
			reporter: ["text", "json-summary", "json"],
		},
	},
});
