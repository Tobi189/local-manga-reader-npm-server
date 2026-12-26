// Isolate the synchronous WebAssembly decoder from the HTTP event loop.
import { createExtractorFromData } from "node-unrar-js";
import fs from "node:fs";
const data = fs.readFileSync(process.argv[2]);
const archive = await createExtractorFromData({ data });
let total = 0,
  count = 0;
const names = [];
for (const h of archive.getFileList().fileHeaders) {
  if (
    ++count > 5000 ||
    h.unpSize > 134217728 ||
    (total += h.unpSize) > 2147483648 ||
    h.flags.encrypted
  )
    throw Error("Archive limits exceeded");
  if (!h.flags.directory && /\.(jpe?g|png|webp|gif|bmp)$/i.test(h.name))
    names.push(h.name);
}
let index = 0;
const output = [];
for (const { fileHeader, extraction } of archive.extract({ files: names })
  .files) {
  if (!extraction || extraction.length !== fileHeader.unpSize)
    throw Error("Damaged RAR");
  fs.writeFileSync(process.argv[3] + "/part" + index++, extraction);
  output.push(fileHeader.name);
}
fs.writeFileSync(process.argv[3] + "/index", JSON.stringify(output));
