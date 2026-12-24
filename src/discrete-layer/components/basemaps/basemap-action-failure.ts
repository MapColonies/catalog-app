import { escape } from 'lodash';
import { IntlShape } from 'react-intl';
import { IError, formatErrors } from '../helpers/errorUtils';

export const formatBasemapActionFailure = (
  intl: IntlShape,
  code: string,
  error: Error,
  basemapName?: string
): IError[] =>
  formatErrors(intl, [error]).map((formatted, index) =>
    index === 0
      ? {
          errText: intl.formatMessage(
            { id: code },
            { value: formatted.errText, name: escape(basemapName ?? '') }
          ),
          level: 'error',
        }
      : { ...formatted, code: undefined, level: 'error' }
  );
