import { defineConfig } from "drizzle-kit";

/** Generates SQL migrations from the schema. The server applies them at start. */
export default defineConfig({
  dialect: "sqlite",
  schema: "./src/server/db/schema.ts",
  out: "./drizzle",
});
