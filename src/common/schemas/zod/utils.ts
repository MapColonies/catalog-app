/**
 * Everything this app does with Zod. This is the only module that imports Zod as a value: every other module
 * speaks the neutral types of `./zod.proxy.types`, so what a schema is made of is read here and nowhere else.
 */
import z from 'zod';
import { zodToJsonSchema } from 'zod-to-json-schema';
import {
  SchemaDateKind,
  SchemaFieldKind,
  SchemaFieldSpec,
  SchemaIssue,
  SchemaObject,
  SchemaParseError,
  SchemaShape,
  SchemaType,
} from './zod.proxy.types';

/**
 * The issues of one parse, each about the value at its own path, and each worded by the schema itself. A key the
 * schema does not declare is one of them: its path is the object that holds it, and its message names the key.
 */
export const toIssues = (error: SchemaParseError): SchemaIssue[] => {
  const issues = error.issues.map((issue) => {
    return { path: issue.path.join('.'), message: issue.message };
  });
  return issues;
};

/** The object a schema is built around, with whatever rules wrap it peeled off, since only an object has fields. */
const toObjectSchema = (schema: SchemaType): SchemaObject => {
  let current: SchemaType = schema;
  while (current instanceof z.ZodEffects) {
    current = current.innerType() as SchemaType;
  }
  return current as SchemaObject;
};

/** The fields of a schema, each a schema of its own, by field name. */
export const getShape = (schema: SchemaType): SchemaShape => {
  return toObjectSchema(schema).shape;
};

/** Puts the rules that wrapped `schema` around `inner`, outermost last, so they run on what `inner` parses. */
const rewrapRules = (schema: SchemaType, inner: SchemaType): SchemaType => {
  if (!(schema instanceof z.ZodEffects)) {
    return inner;
  }
  const rewrapped = new z.ZodEffects({
    ...schema._def,
    schema: rewrapRules(schema.innerType() as SchemaType, inner),
  }) as SchemaType;
  return rewrapped;
};

/**
 * The schema of the given keys alone. It is picked off the object the rules wrap, so a half of it can be parsed
 * without requiring the other half's keys. The rules that wrap the object are left out, unless `keepRules` is
 * set: then they run on the picked half, and must cope with the other half's keys being absent.
 */
export const pickKeys = (
  schema: SchemaType,
  keys: string[],
  { keepRules = false }: { keepRules?: boolean } = {}
): SchemaType => {
  const mask = Object.fromEntries(
    keys.map((key) => {
      return [key, true] as const;
    })
  );
  const picked: SchemaType = toObjectSchema(schema).pick(mask);
  return keepRules ? rewrapRules(schema, picked) : picked;
};

/** Whether a field may be left out: one that states a fallback never has to be filled. */
export const isFieldOptional = (schema: SchemaType): boolean => {
  const isOptional = schema instanceof z.ZodOptional || schema instanceof z.ZodDefault;
  return isOptional;
};

/** Plain JSON Schema (draft-07) of a schema - what Monaco's language service consumes. */
export const toJsonSchema = (schema: SchemaType): Record<string, unknown> => {
  return zodToJsonSchema(schema, {
    target: 'jsonSchema7',
    $refStrategy: 'none',
  }) as Record<string, unknown>;
};

/** The schema that carries the value, with every wrapper that only says how it may be left out peeled off. */
const unwrap = (schema: SchemaType): SchemaType => {
  let current = schema;
  while (
    current instanceof z.ZodOptional ||
    current instanceof z.ZodNullable ||
    current instanceof z.ZodDefault ||
    current instanceof z.ZodEffects
  ) {
    current =
      current instanceof z.ZodEffects
        ? (current._def.schema as SchemaType)
        : (current._def.innerType as SchemaType);
  }
  return current;
};

const isFieldRequired = (schema: SchemaType): boolean => {
  if (
    schema instanceof z.ZodOptional ||
    schema instanceof z.ZodNullable ||
    schema instanceof z.ZodDefault
  ) {
    return false;
  }
  if (schema instanceof z.ZodEffects) {
    return isFieldRequired(schema._def.schema as SchemaType);
  }
  return true;
};

const toKind = (schema: SchemaType): SchemaFieldKind => {
  const unwrapped = unwrap(schema);
  if (unwrapped instanceof z.ZodString) {
    return 'string';
  }
  if (unwrapped instanceof z.ZodNumber) {
    return 'number';
  }
  if (unwrapped instanceof z.ZodBoolean) {
    return 'boolean';
  }
  if (unwrapped instanceof z.ZodEnum || unwrapped instanceof z.ZodNativeEnum) {
    return 'enum';
  }
  const kind =
    unwrapped instanceof z.ZodObject || unwrapped instanceof z.ZodRecord ? 'object' : 'unknown';
  return kind;
};

/** `datetime` for a date and a time, `date` for a date alone; anything else is not a date field. */
const toDateKind = (schema: SchemaType): SchemaDateKind | null => {
  const unwrapped = unwrap(schema);
  if (!(unwrapped instanceof z.ZodString)) {
    return null;
  }
  const kinds = unwrapped._def.checks.map((check) => {
    return check.kind;
  });
  if (kinds.includes('datetime')) {
    return 'datetime';
  }
  const dateKind = kinds.includes('date') ? 'date' : null;
  return dateKind;
};

/** The value the schema falls back to, as a form carries it (every form value is a string). */
const toDefault = (schema: SchemaType): string | null => {
  if (!(schema instanceof z.ZodDefault)) {
    return null;
  }
  const value = (schema._def.defaultValue as () => unknown)();
  const fallback = value === undefined || value === null ? null : String(value);
  return fallback;
};

/** Everything one field's schema states about it. The whole reading of a Zod type ends here. */
export const getFieldSpec = (schema: SchemaType): SchemaFieldSpec => {
  const spec: SchemaFieldSpec = {
    kind: toKind(schema),
    isRequired: isFieldRequired(schema),
    default: toDefault(schema),
    dateKind: toDateKind(schema),
  };

  const unwrapped = unwrap(schema);
  if (unwrapped instanceof z.ZodNumber) {
    for (const check of unwrapped._def.checks) {
      if (check.kind === 'min') {
        spec.min = String(check.value);
      } else if (check.kind === 'max') {
        spec.max = String(check.value);
      }
    }
  } else if (unwrapped instanceof z.ZodString) {
    for (const check of unwrapped._def.checks) {
      if (check.kind === 'min') {
        spec.minLength = check.value;
      } else if (check.kind === 'max') {
        spec.maxLength = check.value;
      } else if (check.kind === 'regex') {
        spec.pattern = check.regex.source;
      }
    }
  }

  return spec;
};
