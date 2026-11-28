import fs from "node:fs";
import path from "node:path";
import zlib from "node:zlib";

const CHUNKS_DIR = path.resolve(process.cwd(), ".next/static/chunks");
const MAX_SINGLE_CHUNK_GZ_KB = 350;
const MAX_TOTAL_JS_GZ_KB = 1200;

if (!fs.existsSync(CHUNKS_DIR)) {
  console.error("ERROR: .next/static/chunks not found. Run `npm run build` first.");
  process.exit(1);
}

function walkJs(dir) {
  let files = [];
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files = files.concat(walkJs(full));
    } else if (entry.isFile() && entry.name.endsWith(".js")) {
      files.push(full);
    }
  }
  return files;
}

const jsFiles = walkJs(CHUNKS_DIR);
let totalGzBytes = 0;
let maxChunkGzBytes = 0;
let maxChunkName = "";

for (const file of jsFiles) {
  const gz = zlib.gzipSync(fs.readFileSync(file));
  totalGzBytes += gz.length;
  if (gz.length > maxChunkGzBytes) {
    maxChunkGzBytes = gz.length;
    maxChunkName = path.relative(CHUNKS_DIR, file);
  }
}

const totalKb = +(totalGzBytes / 1024).toFixed(1);
const maxKb = +(maxChunkGzBytes / 1024).toFixed(1);

console.log(
  `Bundle Check: ${jsFiles.length} JS chunks | Total gzip: ${totalKb} KB (limit ${MAX_TOTAL_JS_GZ_KB} KB) | Largest: ${maxChunkName} (${maxKb} KB, limit ${MAX_SINGLE_CHUNK_GZ_KB} KB)`
);

if (maxKb > MAX_SINGLE_CHUNK_GZ_KB || totalKb > MAX_TOTAL_JS_GZ_KB) {
  console.error("FAIL: Bundle size budget exceeded!");
  process.exit(1);
}
console.log("PASS: Bundle size within budget.");
