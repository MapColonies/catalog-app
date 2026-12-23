import { useIntl } from 'react-intl';
import type { FormikErrors } from 'formik';
import { EntityDescriptorModelType, FieldConfigModelType } from '../../../models';
import { BasemapDraft, BasemapTopLevelDetails } from '../../../models/basemapsManagementStore';
import { useStore } from '../../../models/RootStore';
import { isUnresolvedLayer } from '../../helpers/basemapLayerUtils';
import {
  isValueFilled,
  BasemapDescriptorTypeName,
  getEntityDescriptors,
} from '../../layer-details/utils';
import { emphasizeByHTML } from '../../../../common/helpers/formatters';

export const useBasemapValidation = (): {
  getBasemapFieldConfig: (fieldName: string) => FieldConfigModelType | undefined;
  validateBasemap: (draft: BasemapDraft) => FormikErrors<BasemapTopLevelDetails>;
} => {
  const intl = useIntl();
  const store = useStore();

  const getBasemapFields = (): FieldConfigModelType[] => {
    const entityDescriptors = store.discreteLayersStore.entityDescriptors as
      | EntityDescriptorModelType[]
      | undefined;
    return getEntityDescriptors(BasemapDescriptorTypeName, entityDescriptors ?? []).flatMap(
      (category) => {
        return (category.fields ?? []) as FieldConfigModelType[];
      }
    );
  };

  const getBasemapFieldConfig = (fieldName: string): FieldConfigModelType | undefined => {
    return getBasemapFields().find((field) => {
      return field.fieldName === fieldName;
    });
  };

  const validateBasemap = (draft: BasemapDraft): FormikErrors<BasemapTopLevelDetails> => {
    const fields = getBasemapFields();
    const values: Record<keyof BasemapTopLevelDetails | 'layers', unknown> = {
      name: draft.name,
      isCurrent: draft.isCurrent,
      isForPreview: draft.isForPreview,
      thumbnail: draft.thumbnail?.url,
      layers: draft.layers,
    };
    const errors: Record<string, string> = {};
    fields.forEach((field) => {
      const fieldName = field.fieldName as keyof typeof values;
      if (field.isRequired === true && fieldName in values && !isValueFilled(values[fieldName])) {
        errors[fieldName] = intl.formatMessage(
          { id: 'validation-general.required' },
          { fieldName: emphasizeByHTML(intl.formatMessage({ id: field.label as string })) }
        );
      }
    });
    if (errors.layers === undefined && draft.layers.some((layer) => isUnresolvedLayer(layer))) {
      errors.layers = intl.formatMessage({ id: 'basemap.composer.unresolved-layers' });
    }
    return errors as FormikErrors<BasemapTopLevelDetails>;
  };

  return { getBasemapFieldConfig, validateBasemap };
};
