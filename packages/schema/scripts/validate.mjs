import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import { readFileSync, readdirSync } from "fs";
import { join, dirname } from "path";
import { fileURLToPath } from "url";

const here = dirname(fileURLToPath(import.meta.url));
const schemaPath = join(here, "..", "map.schema.json");
const examplesDir = join(here, "..", "examples");

const ajv = new Ajv2020({ strict: true, allErrors: true });
addFormats(ajv);

const schema = JSON.parse(readFileSync(schemaPath, "utf8"));
const validate = ajv.compile(schema);

const files = readdirSync(examplesDir).filter((f) => f.endsWith(".json"));
if (files.length === 0) {
  console.error(`Nenhum exemplo encontrado em ${examplesDir}`);
  process.exit(1);
}

let failed = false;
for (const file of files) {
  const path = join(examplesDir, file);
  const data = JSON.parse(readFileSync(path, "utf8"));
  const valid = validate(data);
  if (valid) {
    console.log(`OK    ${file}`);
  } else {
    failed = true;
    console.log(`FALHA ${file}`);
    console.log(JSON.stringify(validate.errors, null, 2));
  }
}

process.exit(failed ? 1 : 0);
