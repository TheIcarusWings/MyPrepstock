// SPDX-License-Identifier: GPL-3.0-only
// A small JSON Schema (draft 2020-12) validator for the subset docs/export-format.schema.json uses:
// $ref into $defs, type, const, enum, properties, required, additionalProperties, items, minItems,
// maxItems, minLength, maxLength, pattern, minimum, maximum. No code generation (the CSP has no
// 'unsafe-eval', architecture 15.2), no network, no dependency. It reports the first problem only.
// Additional permission for app-store distribution: see LICENSE-APPSTORE-EXCEPTION.md.

export type JsonSchema = {
  $schema?: string;
  $id?: string;
  title?: string;
  description?: string;
  $ref?: string;
  $defs?: Record<string, JsonSchema>;
  type?: string | string[];
  const?: unknown;
  enum?: unknown[];
  properties?: Record<string, JsonSchema>;
  required?: string[];
  additionalProperties?: boolean | JsonSchema;
  items?: JsonSchema;
  minItems?: number;
  maxItems?: number;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
  minimum?: number;
  maximum?: number;
};

export interface SchemaIssue {
  /** Property names and array indexes from the root to the failing value. */
  path: Array<string | number>;
  keyword: string;
  /** The `$defs` name in force at the failing value (e.g. `LocalDate`), when there is one. */
  def: string | null;
}

/** `Object.hasOwn`, without needing iOS 15.4. */
const own = (obj: object, key: string): boolean => Object.prototype.hasOwnProperty.call(obj, key);

const patterns = new Map<string, RegExp>();
function regex(source: string): RegExp {
  let re = patterns.get(source);
  if (!re) {
    re = new RegExp(source, 'u');
    patterns.set(source, re);
  }
  return re;
}

function typeOf(value: unknown): string {
  if (value === null) return 'null';
  if (Array.isArray(value)) return 'array';
  if (typeof value === 'number') return Number.isInteger(value) ? 'integer' : 'number';
  return typeof value;
}

function typeMatches(wanted: string, value: unknown): boolean {
  const actual = typeOf(value);
  return wanted === actual || (wanted === 'number' && actual === 'integer');
}

/** Returns the first problem, or null when `value` satisfies `schema`. */
export function validateSchema(schema: JsonSchema, value: unknown): SchemaIssue | null {
  const root = schema;
  const visit = (s: JsonSchema, v: unknown, path: Array<string | number>, def: string | null): SchemaIssue | null => {
    const fail = (keyword: string): SchemaIssue => ({ path, keyword, def });
    if (s.$ref !== undefined) {
      const name = s.$ref.replace(/^#\/\$defs\//, '');
      const target = root.$defs?.[name];
      if (!target || !own(root.$defs ?? {}, name)) throw new Error(`Unknown $ref ${s.$ref}`);
      return visit(target, v, path, name);
    }
    if (s.type !== undefined) {
      const wanted = Array.isArray(s.type) ? s.type : [s.type];
      if (!wanted.some((t) => typeMatches(t, v))) return fail('type');
    }
    if (s.const !== undefined && v !== s.const) return fail('const');
    if (s.enum !== undefined && !s.enum.includes(v)) return fail('enum');
    if (typeof v === 'string') {
      if (s.minLength !== undefined && [...v].length < s.minLength) return fail('minLength');
      if (s.maxLength !== undefined && [...v].length > s.maxLength) return fail('maxLength');
      if (s.pattern !== undefined && !regex(s.pattern).test(v)) return fail('pattern');
    }
    if (typeof v === 'number') {
      if (s.minimum !== undefined && v < s.minimum) return fail('minimum');
      if (s.maximum !== undefined && v > s.maximum) return fail('maximum');
    }
    if (Array.isArray(v)) {
      if (s.minItems !== undefined && v.length < s.minItems) return fail('minItems');
      if (s.maxItems !== undefined && v.length > s.maxItems) return fail('maxItems');
      if (s.items !== undefined) {
        for (let i = 0; i < v.length; i += 1) {
          const issue = visit(s.items, v[i], [...path, i], null);
          if (issue) return issue;
        }
      }
    }
    if (typeof v === 'object' && v !== null && !Array.isArray(v)) {
      const obj = v as Record<string, unknown>;
      // Own properties only: `constructor`, `toString` or `__proto__` must not pass as known (m1).
      for (const key of s.required ?? []) {
        if (!own(obj, key)) return { path: [...path, key], keyword: 'required', def: null };
      }
      for (const [key, child] of Object.entries(obj)) {
        const known = s.properties !== undefined && own(s.properties, key) ? s.properties[key] : undefined;
        if (known) {
          const issue = visit(known, child, [...path, key], null);
          if (issue) return issue;
        } else if (s.additionalProperties === false) {
          return { path: [...path, key], keyword: 'additionalProperties', def: null };
        } else if (typeof s.additionalProperties === 'object') {
          const issue = visit(s.additionalProperties, child, [...path, key], null);
          if (issue) return issue;
        }
      }
    }
    return null;
  };
  return visit(schema, value, [], null);
}
