/**
 * Validation of the extras of an external layer: the mandatory ones, each edited in an input of its own, and the
 * rest, edited as JSON. Every issue is reported where its value is edited.
 */
import { ImageryProtocolType } from '../../../../common/models/protocol-type.enum';
import {
  ProtocolSchemaPolicy,
  getProtocolSchema,
} from '../../../../common/schemas/protocols/protocols.schemas';
import {
  getMandatoryFieldSpecs,
  getMandatoryKeys,
  getProtocolSchemaByMode,
} from '../../../../common/schemas/protocols/utils';
import { toIssues } from '../../../../common/schemas/zod/utils';
import { SchemaIssue } from '../../../../common/schemas/zod/zod.proxy.types';

export const mandatoryValuesToExtras = (
  type: ImageryProtocolType,
  values: Record<string, unknown>,
  policy?: ProtocolSchemaPolicy
): Record<string, unknown> => {
  const extras: Record<string, unknown> = {};
  getMandatoryFieldSpecs(type, policy).forEach(([key, spec]) => {
    const raw = values[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return;
    }
    extras[key] = spec.kind === 'number' ? Number(raw) : String(raw).trim();
  });
  return extras;
};

export interface OptionalExtrasResult {
  optional: Record<string, unknown>;
  editorIssues: SchemaIssue[];
}

/** The extras the editor's text holds. Only the text itself is judged here, never what it says. */
const parseOptionalText = (optionalText: string): OptionalExtrasResult => {
  const editorIssues: SchemaIssue[] = [];
  let optional: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(optionalText.trim() === '' ? '{}' : optionalText);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      editorIssues.push({ path: '', message: 'Expected a JSON object' });
    } else {
      optional = parsed as Record<string, unknown>;
    }
  } catch (e) {
    editorIssues.push({ path: '', message: `Invalid JSON: ${(e as Error).message}` });
  }
  return { optional, editorIssues };
};

export const validateOptionalExtras = (
  type: ImageryProtocolType,
  optionalText: string,
  policy?: ProtocolSchemaPolicy
): OptionalExtrasResult => {
  const { optional, editorIssues } = parseOptionalText(optionalText);
  const result = getProtocolSchemaByMode(type, 'optional', policy).safeParse(optional);
  if (!result.success) {
    editorIssues.push(...toIssues(result.error));
  }
  return { optional, editorIssues };
};

export interface ExtrasValidationResult {
  /** Merged extras (mandatory inputs + optional JSON); the JSON half is left out while its text is not an object. */
  extras: Record<string, unknown>;
  valid: boolean;
  /** Issues of mandatory inputs, by extra name. */
  fieldIssues: Record<string, string>;
  /** Issues of the optional JSON editor (also unknown or misplaced keys). */
  editorIssues: SchemaIssue[];
}

/**
 * The extras a save would store, and what is wrong with them: the editor's text merged with the mandatory inputs,
 * judged once by the schema of the protocol. Every issue is routed to where its value is edited - a mandatory extra
 * to its input, anything else to the editor - and nothing either half already reported on its own is repeated here.
 */
export const validateExtras = (
  type: ImageryProtocolType,
  mandatoryValues: Record<string, unknown>,
  optionalText: string,
  policy?: ProtocolSchemaPolicy
): ExtrasValidationResult => {
  const { optional, editorIssues } = parseOptionalText(optionalText);
  const extras = { ...optional, ...mandatoryValuesToExtras(type, mandatoryValues, policy) };

  const mandatoryKeys = new Set(getMandatoryKeys(type));
  const fieldIssues: Record<string, string> = {};
  const result = getProtocolSchema(type, policy).safeParse(extras);
  if (!result.success) {
    toIssues(result.error).forEach(({ path, message }) => {
      const key = path.split('.')[0];
      if (mandatoryKeys.has(key)) {
        fieldIssues[key] ??= message;
      } else {
        editorIssues.push({ path, message });
      }
    });
  }

  const valid = editorIssues.length === 0 && Object.keys(fieldIssues).length === 0;
  return { extras, valid, fieldIssues, editorIssues };
};
