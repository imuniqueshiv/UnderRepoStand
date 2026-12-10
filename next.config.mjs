const basePath = process.env.PAGES_BASE_PATH || "";
if (basePath && !/^\/[A-Za-z0-9_-]+$/.test(basePath))
  throw new Error("Invalid Pages base path");
const config = {
  output: "export",
  trailingSlash: true,
  basePath,
  devIndicators: false,
};
export default config;
