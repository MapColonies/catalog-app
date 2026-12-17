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
  extras: Record<string, unknown>;
  valid: boolean;
  fieldIssues: Record<string, string>;
  editorIssues: SchemaIssue[];
}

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
