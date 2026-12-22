#!/usr/bin/env node
// Lists every operation of an OpenAPI 3 description as a Markdown table, to choose which ones become MCP
// tools: method, path, operation id, summary, parameters, whether it takes a body, whether it needs
// authentication, and whether it reads or writes. A parameter given as a `$ref` is followed within the
// description; one the script cannot follow is listed as the reference and named on stderr, never dropped.
//
//   node openapi-inventory.mjs openapi.json
//
// A YAML description is converted first: npx js-yaml openapi.yaml > openapi.json

import { readFile } from 'node:fs/promises';

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

function cell(value) {
  return String(value ?? '').replace(/\|/g, '\\|').replace(/\s+/g, ' ').trim();
}

// The value a JSON pointer of the description names (`#/components/parameters/BookId`), or undefined.
function pointed(spec, pointer) {
  let node = spec;
  for (const part of pointer.slice(2).split('/')) {
    let key;
    try {
      key = decodeURIComponent(part).replaceAll('~1', '/').replaceAll('~0', '~');
    } catch {
      return undefined;
    }
    if (node === null || typeof node !== 'object' || !Object.hasOwn(node, key)) {
      return undefined;
    }
    node = node[key];
  }
  return node;
}

// A value with its references followed, as OpenAPI lets a parameter be a Reference Object: through as many
// references as it takes within the description. Another file's reference, a missing one or a loop gives null.
function resolved(spec, value) {
  const seen = new Set();
  let current = value;
  while (typeof current?.$ref === 'string') {
    const ref = current.$ref;
    if (!ref.startsWith('#/') || seen.has(ref)) {
      return null;
    }
    seen.add(ref);
    current = pointed(spec, ref);
    if (current === undefined) {
      return null;
    }
  }
  return current;
}

// The operation's parameters after the path's, an operation's parameter taking the place of the path's of the same
// name and location, as OpenAPI says. A reference the script cannot follow, or one that reaches something other
// than a parameter, such as a schema, is listed as itself and in `unread`.
function parametersOf(spec, pathItem, operation, unread) {
  const listed = [];
  for (const entry of [...(pathItem.parameters ?? []), ...(operation.parameters ?? [])]) {
    const parameter = resolved(spec, entry);
    const named = typeof parameter?.name === 'string' && typeof parameter?.in === 'string';
    if (!named && typeof entry?.$ref === 'string') {
      unread.push(entry.$ref);
      listed.push({ key: null, text: `$ref ${entry.$ref}` });
      continue;
    }
    if (!parameter?.name) {
      continue;
    }
    const key = `${parameter.in} ${parameter.name}`;
    const text = `${parameter.name} (${parameter.in}${parameter.required ? ', required' : ''})`;
    const at = listed.findIndex((item) => item.key === key);
    listed.splice(at === -1 ? listed.length : at, at === -1 ? 0 : 1, { key, text });
  }
  return listed.map((item) => item.text);
}

function needsAuth(operation, globalSecurity) {
  const security = operation.security ?? globalSecurity ?? [];
  return security.some((requirement) => Object.keys(requirement).length > 0);
}

function inventory(spec, warnings) {
  const rows = [];
  for (const [path, pathItem] of Object.entries(spec.paths ?? {})) {
    for (const method of METHODS.filter((name) => pathItem[name])) {
      const operation = pathItem[method];
      const unread = [];
      const parameters = parametersOf(spec, pathItem, operation, unread);
      for (const ref of unread) {
        const where = `${method.toUpperCase()} ${path}`;
        warnings.push(`${where}: could not read $ref ${ref} as a parameter; listed as the reference`);
      }
      rows.push({
        method: method.toUpperCase(),
        path,
        operationId: operation.operationId ?? '',
        summary: operation.summary ?? operation.description ?? '',
        parameters: parameters.join(', '),
        body: operation.requestBody ? 'yes' : '',
        auth: needsAuth(operation, spec.security) ? 'yes' : '',
        kind: method === 'get' ? 'read' : 'write',
      });
    }
  }
  return rows;
}

async function main() {
  const file = process.argv[2];
  if (!file || !file.endsWith('.json')) {
    throw new Error('Usage: openapi-inventory.mjs <openapi.json>; convert YAML first: npx js-yaml a.yaml > a.json');
  }
  const spec = JSON.parse(await readFile(file, 'utf8'));
  const warnings = [];
  const rows = inventory(spec, warnings);
  for (const warning of warnings) {
    console.error(warning);
  }
  console.log(`${spec.info?.title ?? 'API'}: ${rows.length} operations\n`);
  console.log('| Method | Path | Operation | Summary | Parameters | Body | Auth | Kind |');
  console.log('| --- | --- | --- | --- | --- | --- | --- | --- |');
  for (const row of rows) {
    console.log(`| ${[row.method, row.path, row.operationId, row.summary, row.parameters, row.body, row.auth, row.kind]
      .map(cell).join(' | ')} |`);
  }
}

main().catch((error) => {
  console.error(error instanceof Error ? error.message : error);
  process.exitCode = 1;
});
