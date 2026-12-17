// Single import point for `zod` types. No other file should import from that package directly: the one module
// that imports Zod as a value is `./utils`, which is where a schema is read, parsed and converted.
import type { ZodError, ZodObject, ZodRawShape, ZodTypeAny } from 'zod';

/** A schema of any shape: what a caller holds, parses with and picks from, without naming the library. */
export type SchemaType = ZodTypeAny;

/** An object schema: the only shape whose fields can be read one by one. */
export type SchemaObject = ZodObject<ZodRawShape>;

/** The fields of an object schema, each a schema of its own, by field name. */
export type SchemaShape = ZodRawShape;

/** What a failed parse reports, as handed to `toIssues`; nothing reads it without converting it first. */
export type SchemaParseError = ZodError;

/**
 * One thing a parse found wrong, about the value at `path` (dotted, and empty for the object itself).
 * Structured out of the library's own issue: no code, no union internals, and a path that is already a string.
 * `JsonValidationIssue` of the Monaco editor is the same shape, and stays a separate type of a separate layer.
 */
export interface SchemaIssue {
  path: string;
  message: string;
}

/** What a field holds, as its schema declares it. */
export type SchemaFieldKind = 'string' | 'number' | 'boolean' | 'enum' | 'object' | 'unknown';

/** The granularity of a date field, for a field that is a date at all. */
export type SchemaDateKind = 'date' | 'datetime';

/**
 * Everything one field's schema states about it, with nothing of the library left in it: what it holds, whether
 * it must be filled, what it falls back to, and how it is constrained. `min`/`max` are strings because that is
 * how a constraint is carried downstream, where it may also name another field.
 */
export interface SchemaFieldSpec {
  kind: SchemaFieldKind;
  isRequired: boolean;
  /** The value the schema falls back to, as a form carries it; `null` when the schema states none. */
  default: string | null;
  dateKind: SchemaDateKind | null;
  min?: string;
  max?: string;
  minLength?: number;
  maxLength?: number;
  pattern?: string;
}
