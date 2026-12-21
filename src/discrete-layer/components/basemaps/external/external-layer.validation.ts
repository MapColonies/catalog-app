import { ImageryProtocolType } from '../../../../common/models/protocol-type.enum';
import {
  ProtocolSchemaPolicy,
  getProtocolSchema,
} from '../../../../common/schemas/protocols/protocols.schemas';
import * as protocolSchemaUtils from '../../../../common/schemas/protocols/utils';
import * as zodSchemaUtils from '../../../../common/schemas/zod/utils';
import { SchemaIssue } from '../../../../common/schemas/zod/zod.proxy.types';

const formatSchemaIssue = ({ path, message }: SchemaIssue): string => {
  // const text = path === '' ? message : `${path}: ${message}`;
  // return text;
  return message;
};

/** The message of each issue by the top-level key it is about (empty for the whole object); the first one wins. */
type IssuesByKey = Record<string, string>;

const getKey = (issue: SchemaIssue): string => {
  const [key] = issue.path.split('.');
  return key;
};

interface OptionalExtrasResult {
  optional: Record<string, unknown>;
  editorIssues: IssuesByKey;
}

const parseOptionalText = (optionalText: string): OptionalExtrasResult => {
  const editorIssues: IssuesByKey = {};
  let optional: Record<string, unknown> = {};
  try {
    const parsed: unknown = JSON.parse(optionalText.trim() === '' ? '{}' : optionalText);
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
      editorIssues[''] = 'Expected a JSON object';
    } else {
      optional = parsed as Record<string, unknown>;
    }
  } catch (e) {
    editorIssues[''] = `Invalid JSON: ${(e as Error).message}`;
  }
  return { optional, editorIssues };
};

export const validateOptionalExtras = (
  type: ImageryProtocolType,
  optionalText: string,
  policy?: ProtocolSchemaPolicy
): OptionalExtrasResult => {
  const { optional, editorIssues } = parseOptionalText(optionalText);
  const result = protocolSchemaUtils
    .getProtocolSchemaByMode(type, 'optional', policy)
    .safeParse(optional);
  if (!result.success) {
    zodSchemaUtils.toIssues(result.error).forEach((issue) => {
      editorIssues[getKey(issue)] ??= formatSchemaIssue(issue);
    });
  }
  return { optional, editorIssues };
};

export interface ExtrasValidationResult {
  extras: Record<string, unknown>;
  valid: boolean;
  fieldIssues: IssuesByKey;
  editorIssues: IssuesByKey;
}

export const validateExtras = (
  type: ImageryProtocolType,
  mandatoryValues: Record<string, unknown>,
  optionalText: string,
  policy?: ProtocolSchemaPolicy
): ExtrasValidationResult => {
  const { optional, editorIssues } = parseOptionalText(optionalText);
  const extras = { ...optional, ...mandatoryValues };

  const mandatoryKeys = new Set(protocolSchemaUtils.getMandatoryKeys(type));
  const fieldIssues: IssuesByKey = {};
  const result = getProtocolSchema(type, policy).safeParse(extras);
  if (!result.success) {
    zodSchemaUtils.toIssues(result.error).forEach((issue) => {
      const key = getKey(issue);
      const message = formatSchemaIssue(issue);
      if (mandatoryKeys.has(key)) {
        fieldIssues[key] ??= message;
      } else {
        editorIssues[key] ??= message;
      }
    });
  }

  const valid = Object.keys(editorIssues).length === 0 && Object.keys(fieldIssues).length === 0;
  return { extras, valid, fieldIssues, editorIssues };
};
