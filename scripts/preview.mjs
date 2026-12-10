import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname, resolve, sep } from "node:path";
import { pathToFileURL } from "node:url";
export const prefix = "/UnderRepoStand";
export function preview(port = 4173, base = prefix) {
  const root = resolve("out");
  const mime = {
    ".html": "text/html; charset=utf-8",
    ".js": "text/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".svg": "image/svg+xml",
    ".woff2": "font/woff2",
    ".txt": "text/plain",
  };
  const server = createServer(async (req, res) => {
    try {
      const path = decodeURIComponent(
        new URL(req.url, "http://localhost").pathname,
      );
      if (path === base && base) {
        res.writeHead(308, { Location: base + "/" }).end();
        return;
      }
      if (
        !path.startsWith(base + "/") ||
        path.includes("\\") ||
        path.includes("\0")
      )
        throw Error();
      const local = resolve(
        root,
        "." +
          path.slice(base.length) +
          (path.endsWith("/") ? "index.html" : ""),
      );
      if (!local.startsWith(root + sep)) throw Error();
      const data = await readFile(local);
      res
        .writeHead(200, {
          "Content-Type": mime[extname(local)] ?? "application/octet-stream",
        })
        .end(data);
    } catch {
      res.writeHead(404).end("File not found");
    }
  });
  return new Promise((done, reject) =>
    server.once("error", reject).listen(port, "127.0.0.1", () => done(server)),
  );
}
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  const port = Number(process.env.PORT || 4173),
    base = process.argv.includes("--root") ? "" : prefix;
  await preview(port, base);
  console.log("Preview at http://127.0.0.1:" + port + base + "/");
}
