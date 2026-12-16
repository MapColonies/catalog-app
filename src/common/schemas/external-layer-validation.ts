/**
 * Validation of an external layer's options form, in the two halves the user sees them: the mandatory options as
 * form values, the rest as the JSON text of an editor. Each half can be checked on its own, and `validateOptionsForm`
 * checks them merged, so every issue lands where it can be fixed.
 */
import {
  ExternalLayerType,
  OptionsPolicy,
  getMandatoryKeys,
  getModeKeys,
  getOptionsSchema,
  getOptionsSchemaByMode,
} from './external-layer-options';
import { getMandatoryFieldTypes } from './external-layer-descriptors';

/** One thing wrong with the options, at the path of the option it is about (empty for the text as a whole). */
export interface OptionsIssue {
  path: string;
  message: string;
}

/** Form values of the mandatory options, ready for formik (inputs are controlled, so no `undefined`). */
export const getMandatoryInitialValues = (
  type: ExternalLayerType,
  policy?: OptionsPolicy
): Record<string, string> =>
  Object.fromEntries(getMandatoryFieldTypes(type, policy).map(([key]) => [key, '']));

/** Form values -> options: empty inputs are dropped, numeric inputs converted. */
export const mandatoryValuesToOptions = (
  type: ExternalLayerType,
  values: Record<string, unknown>,
  policy?: OptionsPolicy
): Record<string, unknown> => {
  const options: Record<string, unknown> = {};
  getMandatoryFieldTypes(type, policy).forEach(([key, uiType]) => {
    const raw = values[key];
    if (raw === undefined || raw === null || String(raw).trim() === '') {
      return;
    }
    options[key] = uiType === 'number' ? Number(raw) : String(raw).trim();
  });
  return options;
};

export interface OptionalOptionsResult {
  /** Parsed options from the optional editor's JSON text (empty while the text is not a valid object). */
  optional: Record<string, unknown>;
  /** Issues of the optional JSON editor: invalid JSON, keys that belong to the mandatory inputs or to neither
   * group, and schema violations of its own keys. Mandatory-field issues are left to `validateMandatoryOptions`. */
  editorIssues: OptionsIssue[];
}

/**
 * Validates the optional JSON editor's text on its own - no mandatory values involved - so it can run standalone
 * (e.g. on blur of the editor) without waiting for a save attempt. Checked against the schema of only the
 * optional keys (`getOptionsSchemaByMode`), not the full schema, so it neither requires the mandatory keys nor
 * runs cross-field refinements that span both halves; `validateOptionsForm` re-checks the merged options for those.
 */
export const validateOptionalOptions = (
  type: ExternalLayerType,
  optionalText: string,
  policy?: OptionsPolicy
): OptionalOptionsResult => {
  const editorIssues: OptionsIssue[] = [];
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

  const optionalKeys = new Set(getModeKeys(type, 'optional'));
  const misplaced = Object.keys(optional).filter((key) => !optionalKeys.has(key));
  misplaced.forEach((key) => {
    editorIssues.push({ path: key, message: 'Option is not part of the optional options' });
  });

  // Keys outside the optional shape (e.g. a misplaced mandatory key) are silently stripped by this schema,
  // not reported again: they were already reported above.
  const result = getOptionsSchemaByMode(type, 'optional', policy).safeParse(optional);
  if (!result.success) {
    result.error.issues.forEach(({ path, message }) => {
      editorIssues.push({ path: path.join('.'), message });
    });
  }

  return { optional, editorIssues };
};

interface MandatoryOptionsResult {
  /** Mandatory options converted from the form values (empty inputs dropped, numeric inputs converted). */
  options: Record<string, unknown>;
  /** Issues of mandatory inputs, by option name. Optional-field issues are left to `validateOptionalOptions`. */
  fieldIssues: Record<string, string>;
}

/**
 * Validates the mandatory field values on their own - no optional options involved. Cross-field rules spanning
 * both halves are not checked here; `validateOptionsForm` re-checks the merged options for those.
 */
const validateMandatoryOptions = (
  type: ExternalLayerType,
  mandatoryValues: Record<string, unknown>,
  policy?: OptionsPolicy
): MandatoryOptionsResult => {
  const mandatoryKeys = new Set(getMandatoryKeys(type));
  const mandatoryOptions = mandatoryValuesToOptions(type, mandatoryValues, policy);
  const result = getOptionsSchema(type, policy).safeParse(mandatoryOptions);
  if (result.success) {
    return { options: mandatoryOptions, fieldIssues: {} };
  }

  const fieldIssues: Record<string, string> = {};
  result.error.issues.forEach(({ path, message }) => {
    const key = String(path[0] ?? '');
    if (mandatoryKeys.has(key)) {
      fieldIssues[key] ??= message;
    }
  });
  return { options: mandatoryOptions, fieldIssues };
};

export interface OptionsFormResult {
  /** Merged options (mandatory inputs + optional JSON); the JSON half is left out while its text is not an object. */
  options: Record<string, unknown>;
  valid: boolean;
  /** Issues of mandatory inputs, by option name. */
  fieldIssues: Record<string, string>;
  /** Issues of the optional JSON editor (also unknown or misplaced keys). */
  editorIssues: OptionsIssue[];
}

/**
 * Combines `validateMandatoryOptions` and `validateOptionalOptions`, then re-validates the merged options
 * against the full schema so cross-field rules spanning both halves still apply, routing every extra issue
 * to where the user can fix it. Used on save, where everything must be checked at once.
 */
export const validateOptionsForm = (
  type: ExternalLayerType,
  mandatoryValues: Record<string, unknown>,
  optionalText: string,
  policy?: OptionsPolicy
): OptionsFormResult => {
  const { optional, editorIssues } = validateOptionalOptions(type, optionalText, policy);
  const { options: mandatoryOptions, fieldIssues } = validateMandatoryOptions(
    type,
    mandatoryValues,
    policy
  );

  const options = { ...optional, ...mandatoryOptions };
  const mandatoryKeys = new Set(getMandatoryKeys(type));
  const misplacedPaths = new Set(editorIssues.map((issue) => issue.path));
  const result = getOptionsSchema(type, policy).safeParse(options);
  if (!result.success) {
    result.error.issues.forEach(({ path, message }) => {
      const key = String(path[0] ?? '');
      const fullPath = path.join('.');
      if (mandatoryKeys.has(key)) {
        fieldIssues[key] ??= message;
      } else if (!misplacedPaths.has(fullPath)) {
        editorIssues.push({ path: fullPath, message });
      }
    });
  }

  const valid = editorIssues.length === 0 && Object.keys(fieldIssues).length === 0;
  return { options, valid, fieldIssues, editorIssues };
};
