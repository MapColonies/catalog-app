import z from 'zod';
import {
  ExternalLayerType,
  ExtrasPolicy,
  getMandatoryKeys,
  getExtrasSchema,
  getExtrasSchemaByMode,
} from './external-layer-extras';
import { getMandatoryFieldTypes } from './external-layer-descriptors';

export interface ExtrasIssue {
  path: string;
  message: string;
}

/** An extra the schema it was validated against does not declare: every extras schema is `strict`, so Zod reports it. */
const UNDECLARED_EXTRA_MESSAGE = 'Extra is not part of the extras of this group';

/**
 * The issues of one parse, one per extra: an `unrecognized_keys` issue names its keys instead of pointing at one
 * (its path is the object itself), so it is spread into an issue per key, and every issue names the extra it is about.
 */
const toIssues = (error: z.ZodError): ExtrasIssue[] => {
  const issues = error.issues.flatMap((issue) => {
    if (issue.code === z.ZodIssueCode.unrecognized_keys) {
      return issue.keys.map((key) => {
        return { path: key, message: UNDECLARED_EXTRA_MESSAGE };
      });
    }
    return [{ path: issue.path.join('.'), message: issue.message }];
  });
  return issues;
};

export const mandatoryValuesToExtras = (
  type: ExternalLayerType,
  values: Record<string, unknown>,
  policy?: ExtrasPolicy
): Record<string, unknown> => {
  const extras: Record<string, unknown> = {};
  getMandatoryFieldTypes(type, policy).forEach(([key, uiType]) => {
    const raw = values[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return;
    }
    extras[key] = uiType === 'number' ? Number(raw) : String(raw).trim();
  });
  return extras;
};

export interface OptionalExtrasResult {
  optional: Record<string, unknown>;
  editorIssues: ExtrasIssue[];
}

/** The extras the editor's text holds. Only the text itself is judged here, never what it says. */
const parseOptionalText = (optionalText: string): OptionalExtrasResult => {
  const editorIssues: ExtrasIssue[] = [];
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
  type: ExternalLayerType,
  optionalText: string,
  policy?: ExtrasPolicy
): OptionalExtrasResult => {
  const { optional, editorIssues } = parseOptionalText(optionalText);
  const result = getExtrasSchemaByMode(type, 'optional', policy).safeParse(optional);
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
  editorIssues: ExtrasIssue[];
}

/**
 * The extras a save would store, and what is wrong with them: the editor's text merged with the mandatory inputs,
 * judged once by the schema of the protocol. Every issue is routed to where its value is edited - a mandatory extra
 * to its input, anything else to the editor - and nothing either half already reported on its own is repeated here.
 */
export const validateExtras = (
  type: ExternalLayerType,
  mandatoryValues: Record<string, unknown>,
  optionalText: string,
  policy?: ExtrasPolicy
): ExtrasValidationResult => {
  const { optional, editorIssues } = parseOptionalText(optionalText);
  const extras = { ...optional, ...mandatoryValuesToExtras(type, mandatoryValues, policy) };

  const mandatoryKeys = new Set(getMandatoryKeys(type));
  const fieldIssues: Record<string, string> = {};
  const result = getExtrasSchema(type, policy).safeParse(extras);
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
