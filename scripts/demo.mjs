import { build } from "esbuild";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { createServer } from "node:http";

async function render() {
  const read = (path) => readFile(path, "utf8");
  const { version } = JSON.parse(await read("package.json"));
  const { outputFiles } = await build({
    entryPoints: ["demo/app.ts"],
    bundle: true,
    minify: true,
    write: false,
    target: "es2022",
  });
  const worker = JSON.stringify(outputFiles[0].text).replaceAll("<", "\\u003c");
  const css = await read("demo/style.css");
  const js = await read("demo/ui.js");
  const notices =
    (await read("LICENSE")) +
    "\n@eslint-community/regexpp\n" +
    (await read("node_modules/@eslint-community/regexpp/LICENSE"));
  return (await read("demo/index.html"))
    .replace("</head>", () => "<!--\n" + notices + "\n-->\n</head>")
    .replace("{{version}}", version)
    .replace("{{css}}", () => css)
    .replace("{{js}}", () => "const workerCode=" + worker + ";\n" + js);
}
await mkdir("site", { recursive: true });
await writeFile("site/index.html", await render());
if (process.argv.includes("--serve")) {
  createServer(async (req, res) => {
    if (!["/", "/index.html"].includes(req.url))
      return res.writeHead(404).end();
    try {
      const html = await render();
      res
        .writeHead(200, {
          "Content-Type": "text/html; charset=utf-8",
          "Cache-Control": "no-store",
        })
        .end(html);
    } catch (error) {
      console.error(error);
      res.writeHead(500).end("Demo build failed. See terminal.");
    }
  }).listen(8000, "127.0.0.1", () => console.log("http://127.0.0.1:8000"));
}
