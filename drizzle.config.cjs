const { loadEnvConfig } = require("@next/env");
const { defineConfig } = require("drizzle-kit");

loadEnvConfig(process.cwd(), true);
module.exports = defineConfig({
  dialect: "postgresql",
  schema: "./src/services/schema.js",
  out: "./drizzle",
  dbCredentials: { url: process.env.DATABASE_URL_UNPOOLED || "" },
});
