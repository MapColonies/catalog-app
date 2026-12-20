import { useCallback, useEffect, useState } from 'react';
import { isEqual } from 'lodash';
import { useIntl } from 'react-intl';
import type { FormikErrors } from 'formik';
import type { ICesiumImageryLayer } from '@map-colonies/react-components';
import { Mode } from '../../../../common/models/mode.enum';
import { BasemapModelType } from '../../../models/BasemapModel';
import { BasemapLayerProps } from '../../../models/BasemapLayerModelBase.props';
import { BasemapInput, BasemapLayerInput } from '../../../models/RootStore.base';
import { EntityDescriptorModelType, FieldConfigModelType } from '../../../models';
import { useStore } from '../../../models/RootStore';
import { COMPOSER_META_KEY, IComposerMeta, LayersManager } from '../basemap-map-layers.utils';
import { toInputLayerSource } from '../../../models/basemapsManagementStore';
import {
  buildRasterLayerFromBasemapLayer,
  isUnresolvedLayer,
} from '../../helpers/basemapLayerUtils';
import {
  isValueFilled,
  BasemapDescriptorTypeName,
  getEntityDescriptors,
} from '../../layer-details/utils';
import { useMapViewer } from '../../map-container/cesium-map-viewer.bridge';
import { useBasemapMapLayers } from '../basemap-map-layers.hook';
import { emphasizeByHTML } from '../../../../common/helpers/formatters';
import { omitDeep } from '../../../../common/helpers/object';

export type BasemapTopLevelDetails = Pick<
  BasemapInput,
  'name' | 'isCurrent' | 'isForPreview' | 'thumbnail'
>;

const isSameLayerSource = (
  source: IComposerMeta['source'] | undefined,
  other: IComposerMeta['source'] | undefined
): boolean => {
  const normalize = (value: IComposerMeta['source'] | undefined): unknown => {
    return omitDeep(value ?? {}, ['__typename']);
  };
  const isSame = isEqual(normalize(source), normalize(other));
  return isSame;
};

const getComposerMeta = (layer: ICesiumImageryLayer): IComposerMeta | undefined => {
  return layer.meta?.[COMPOSER_META_KEY] as IComposerMeta | undefined;
};

const getComposerLayers = (layersManager: LayersManager | undefined): ICesiumImageryLayer[] => {
  if (layersManager === undefined) {
    return [];
  }
  return layersManager.layerList.filter((layer) => {
    return getComposerMeta(layer) !== undefined;
  });
};

const toBasemapLayerRow = (layer: ICesiumImageryLayer, order: number): BasemapLayerProps => {
  return {
    id: layer.meta?.id as string,
    order,
    opacity: layer.alpha,
    shouldBeUsedInModelDraping: layer.meta?.shouldBeUsedInModelDraping as boolean | undefined,
    source: getComposerMeta(layer)?.source,
  };
};

export const useBasemapManager = (): {
  layers: BasemapLayerProps[];
  refreshLayers: () => void;
  addBasemap: (basemap: BasemapModelType | undefined) => void;
  addBasemapLayer: (basemapLayers: BasemapLayerProps[]) => void;
  updateBasemapLayer: (basemapLayers: BasemapLayerProps[]) => void;
  removeLayer: (layerId: string) => void;
  setOpacity: (layerId: string, opacity: number) => void;
  setLayersOrder: (layerIds: string[]) => void;
  convertToInputLayers: () => BasemapLayerInput[];
  getBasemapFieldConfig: (fieldName: string) => FieldConfigModelType | undefined;
  validateBasemap: (details: BasemapTopLevelDetails) => FormikErrors<BasemapTopLevelDetails>;
  clear: () => void;
} => {
  const intl = useIntl();
  const store = useStore();
  const mapViewer = useMapViewer();
  const { addLayers, removeLayer: removeLayerFromMap } = useBasemapMapLayers();
  const layersManager = mapViewer?.layersManager;
  const composingBasemapId = store.basemapsStore.composingBasemapId;
  const mode = store.basemapsStore.composingBasemap === undefined ? Mode.NEW : Mode.EDIT;
  const [layers, setLayers] = useState<BasemapLayerProps[]>([]);

  // Re-reads the composer layers from the map. Call it after every change made to them.
  const refreshLayers = useCallback((): void => {
    setLayers(getComposerLayers(layersManager).map(toBasemapLayerRow));
  }, [layersManager, composingBasemapId]);

  useEffect(() => {
    refreshLayers();
  }, [refreshLayers]);

  const getTopOrder = useCallback((): number => {
    return layersManager?.layerList.length ?? 0;
  }, [layersManager]);

  const addBasemapLayersToMap = useCallback(
    (basemapLayers: BasemapLayerProps[]): void => {
      if (composingBasemapId === undefined) {
        return;
      }
      addLayers(basemapLayers, mode);
      refreshLayers();
    },
    [composingBasemapId, mode, addLayers, refreshLayers]
  );

  const addBasemap = useCallback(
    (basemap: BasemapModelType | undefined): void => {
      addBasemapLayersToMap(basemap?.layers ?? []);
    },
    [addBasemapLayersToMap]
  );

  // `layerIds` are the composer layers ordered bottom to top. On the basemaps tab they are the only layers on the map.
  const setLayersOrder = useCallback(
    (layerIds: string[]): void => {
      try {
        layersManager?.setLayersOrder(layerIds);
      } catch (error) {
        console.error(error);
      } finally {
        // the grid may already show the new order, so it is re-read from the map in any case
        refreshLayers();
      }
    },
    [layersManager, refreshLayers]
  );

  const getComposerLayerIds = useCallback((): string[] => {
    return getComposerLayers(layersManager).map((composerLayer) => {
      return composerLayer.meta?.id as string;
    });
  }, [layersManager]);

  // Only adds. A layer whose id is already in the composer is reported and skipped.
  // The added layers are placed above the existing ones.
  const addBasemapLayer = useCallback(
    (basemapLayers: BasemapLayerProps[]): void => {
      const currentIds = getComposerLayerIds();
      const topOrder = getTopOrder();
      const layersToAdd: BasemapLayerProps[] = [];
      basemapLayers.forEach((basemapLayer) => {
        if (
          currentIds.includes(basemapLayer.id as string) ||
          layersToAdd.some((layer) => layer.id === basemapLayer.id)
        ) {
          console.error(`Cannot add basemap layer, layer ${basemapLayer.id} already exists`);
          return;
        }
        layersToAdd.push({ ...basemapLayer, order: topOrder + layersToAdd.length });
      });
      if (layersToAdd.length > 0) {
        addBasemapLayersToMap(layersToAdd);
      }
    },
    [getComposerLayerIds, getTopOrder, addBasemapLayersToMap]
  );

  const getComposerLayerSource = useCallback(
    (layerId: string): BasemapLayerProps['source'] => {
      const composerLayer = getComposerLayers(layersManager).find((layer) => {
        return layer.meta?.id === layerId;
      });
      return composerLayer === undefined ? undefined : getComposerMeta(composerLayer)?.source;
    },
    [layersManager]
  );

  /**
   * A layer of the map is its imagery provider, and a provider is built from a source: a layer whose source
   * changed - another protocol, url or extras - is rebuilt from the new one rather than adjusted in place, and
   * put back where it was, since a layer is added on top. Opacity and draping are properties of the layer
   * itself, so they are set on it either way.
   */
  const updateBasemapLayer = useCallback(
    (basemapLayers: BasemapLayerProps[]): void => {
      const currentIds = getComposerLayerIds();
      let hasRebuiltLayer = false;
      basemapLayers.forEach((basemapLayer) => {
        const layerId = basemapLayer.id as string;
        if (!currentIds.includes(layerId)) {
          console.error(`Cannot update basemap layer, layer ${layerId} does not exist`);
          return;
        }
        const hasNewSource = !isSameLayerSource(
          basemapLayer.source as IComposerMeta['source'],
          getComposerLayerSource(layerId) as IComposerMeta['source']
        );
        // A source no provider can be built from would leave the layer removed, so it is left as it is.
        if (hasNewSource && buildRasterLayerFromBasemapLayer(basemapLayer) !== undefined) {
          removeLayerFromMap(layerId);
          addLayers([basemapLayer], mode);
          hasRebuiltLayer = true;
        }
        if (basemapLayer.opacity !== undefined) {
          layersManager?.setLayerOpacity(layerId, basemapLayer.opacity);
        }
        if (basemapLayer.shouldBeUsedInModelDraping !== undefined) {
          layersManager?.addMetaToLayer(
            { shouldBeUsedInModelDraping: basemapLayer.shouldBeUsedInModelDraping },
            (cesiumLayer: ICesiumImageryLayer): boolean => {
              return cesiumLayer.meta?.id === layerId;
            }
          );
        }
      });
      if (hasRebuiltLayer) {
        try {
          layersManager?.setLayersOrder(currentIds);
        } catch (error) {
          console.error(error);
        }
      }
      refreshLayers();
    },
    [
      layersManager,
      mode,
      addLayers,
      removeLayerFromMap,
      getComposerLayerIds,
      getComposerLayerSource,
      refreshLayers,
    ]
  );

  const removeLayer = useCallback(
    (layerId: string): void => {
      removeLayerFromMap(layerId);
      refreshLayers();
    },
    [removeLayerFromMap, refreshLayers]
  );

  const setOpacity = useCallback(
    (layerId: string, opacity: number): void => {
      layersManager?.setLayerOpacity(layerId, opacity);
      refreshLayers();
    },
    [layersManager, refreshLayers]
  );

  const convertToInputLayers = (): BasemapLayerInput[] => {
    return getComposerLayers(layersManager).map((layer, index) => {
      const row = toBasemapLayerRow(layer, index);
      return { ...row, source: toInputLayerSource(row.source) } as BasemapLayerInput;
    });
  };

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

  const validateBasemap = (
    details: BasemapTopLevelDetails
  ): FormikErrors<BasemapTopLevelDetails> => {
    const fields = getBasemapFields();
    const values: Record<keyof BasemapTopLevelDetails | 'layers', unknown> = {
      ...details,
      thumbnail: details.thumbnail?.url,
      layers,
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
    const hasUnresolvedLayer = layers.some((layer) => {
      return isUnresolvedLayer(layer);
    });
    if (errors.layers === undefined && hasUnresolvedLayer) {
      errors.layers = intl.formatMessage({ id: 'basemap.composer.unresolved-layers' });
    }
    return errors as FormikErrors<BasemapTopLevelDetails>;
  };

  const clear = useCallback((): void => {
    getComposerLayers(layersManager).forEach((layer) => {
      removeLayerFromMap(layer.meta?.id as string);
    });
    refreshLayers();
  }, [layersManager, removeLayerFromMap, refreshLayers]);

  return {
    layers,
    refreshLayers,
    addBasemap,
    addBasemapLayer,
    updateBasemapLayer,
    removeLayer,
    setOpacity,
    setLayersOrder,
    convertToInputLayers,
    getBasemapFieldConfig,
    validateBasemap,
    clear,
  };
};
