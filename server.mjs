import { createServer } from "node:http";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import { dirname, extname, join, normalize } from "node:path";

const root = process.cwd();
const preferredPort = Number(process.env.PORT || 5173);
const host = process.env.HOST || "0.0.0.0";
const dbPath = join(root, "data", "groupforge-db.json");

const mimeTypes = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
};

function resolvePath(url) {
  const pathname = new URL(url, "http://localhost").pathname;
  const safePath = normalize(pathname).replace(/^(\.\.[/\\])+/, "");
  return join(root, safePath === "/" ? "index.html" : safePath);
}

function emptyDb() {
  return {
    teachers: [],
    classrooms: [],
    students: [],
    groups: [],
    tasks: [],
  };
}

async function readDb() {
  try {
    const data = await readFile(dbPath, "utf8");
    const parsed = JSON.parse(data);
    return { ...emptyDb(), ...parsed };
  } catch {
    return emptyDb();
  }
}

async function writeDb(db) {
  await mkdir(dirname(dbPath), { recursive: true });
  await writeFile(dbPath, `${JSON.stringify({ ...emptyDb(), ...db }, null, 2)}\n`);
}

async function readRequestBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 5_000_000) {
      throw new Error("Request body too large");
    }
  }
  return body;
}

async function handleApi(request, response, pathname) {
  if (pathname !== "/api/db") return false;

  if (request.method === "GET") {
    const db = await readDb();
    response.writeHead(200, {
      "Content-Type": mimeTypes[".json"],
      "Cache-Control": "no-store",
    });
    response.end(JSON.stringify(db));
    return true;
  }

  if (request.method === "POST") {
    try {
      const body = await readRequestBody(request);
      await writeDb(JSON.parse(body || "{}"));
      response.writeHead(200, { "Content-Type": mimeTypes[".json"] });
      response.end(JSON.stringify({ ok: true }));
    } catch (error) {
      response.writeHead(400, { "Content-Type": mimeTypes[".json"] });
      response.end(JSON.stringify({ ok: false, error: error.message }));
    }
    return true;
  }

  response.writeHead(405, { "Content-Type": mimeTypes[".json"] });
  response.end(JSON.stringify({ ok: false, error: "Method not allowed" }));
  return true;
}

function listen(port) {
  const server = createServer(async (request, response) => {
    try {
      const url = new URL(request.url || "/", "http://localhost");
      if (await handleApi(request, response, url.pathname)) return;

      const filePath = resolvePath(request.url || "/");
      const data = await readFile(filePath);
      response.writeHead(200, {
        "Content-Type": mimeTypes[extname(filePath)] || "application/octet-stream",
      });
      response.end(data);
    } catch {
      const fallback = await readFile(join(root, "index.html"));
      response.writeHead(200, { "Content-Type": mimeTypes[".html"] });
      response.end(fallback);
    }
  });

  server.on("error", (error) => {
    if (error.code === "EADDRINUSE") {
      listen(port + 1);
      return;
    }
    throw error;
  });

  server.listen(port, host, () => {
    const shownHost = host === "0.0.0.0" ? "localhost" : host;
    console.log(`GroupForge running at http://${shownHost}:${port}`);
    console.log(`Shared database: ${dbPath}`);
  });
}

listen(preferredPort);
