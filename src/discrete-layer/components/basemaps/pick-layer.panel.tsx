import React, { useCallback, useMemo, useState } from 'react';
import { useIntl } from 'react-intl';
import { Box } from '@map-colonies/react-components';
import { Checkbox, Typography } from '@map-colonies/react-core';
import { v4 as uuidv4 } from 'uuid';
import { observer } from 'mobx-react';
import { useEnums } from '../../../common/hooks/useEnum.hook';
import { isPublished } from '../../../common/helpers/style';
import {
  TreeRootSection,
  TreeRootName,
  getAllowedTreeRootSections,
} from '../../models/catalogTreeStore';
import { RasterUniquenessProps } from '../../models/RasterUniquenessModelBase.props';
import { LayerRasterRecordModelType } from '../../models/LayerRasterRecordModel';
import { ILayerImage } from '../../models/layerImage';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { isResolvedCatalogSource, toCatalogResourceSource } from '../helpers/basemapLayerUtils';
import { RecordType } from '../../models/RecordTypeEnum';
import { useStore } from '../../models/RootStore';
import { CatalogPicker, CatalogPickerSelection } from '../catalog-picker/catalog-picker';
import { SourceType } from '../../models/SourceTypeEnum';

import './pick-layer.panel.css';

const LAYER_ROOTS_NAMES: TreeRootName[] = ['catalog', 'bests'];

const DEFAULT_OPACITY = 1;

const CATALOGS_TO_FETCH = [RecordType.RECORD_RASTER];

interface BasemapLayerSettingsProps {
  opacity: number;
  shouldBeUsedInModelDraping: boolean;
  onOpacityChange: (opacity: number) => void;
  onModelDrapingChange: (shouldBeUsedInModelDraping: boolean) => void;
}

const BasemapLayerSettings: React.FC<BasemapLayerSettingsProps> = ({
  opacity,
  shouldBeUsedInModelDraping,
  onOpacityChange,
  onModelDrapingChange,
}) => {
  const intl = useIntl();
  const opacityPercent = Math.round(opacity * 100);

  return (
    <Box className="basemapLayerSettings">
      <Box className="basemapLayerOpacity">
        <Typography use="body2">
          {intl.formatMessage({ id: 'basemap.composer.layers.opacity' })}
        </Typography>
        <input
          type="range"
          min={0}
          max={100}
          step={1}
          value={opacityPercent}
          onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
            onOpacityChange(Number(event.currentTarget.value) / 100)
          }
        />
        <Typography use="body2">{opacityPercent}</Typography>
      </Box>
      <Checkbox
        label={intl.formatMessage({ id: 'basemap.composer.layers.model-draping' })}
        checked={shouldBeUsedInModelDraping}
        onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
          onModelDrapingChange(event.currentTarget.checked)
        }
      />
    </Box>
  );
};

interface PickLayerPanelProps {
  sourceType: SourceType;
  existingLayersUniqueness?: RasterUniquenessProps[];
  layer?: BasemapLayerProps;
  onBasemapLayerSelected: (layers: BasemapLayerProps[]) => void;
  onClose: () => void;
}

export const PickLayerPanel: React.FC<PickLayerPanelProps> = observer(
  ({ sourceType, existingLayersUniqueness, layer, onBasemapLayerSelected, onClose }) => {
    const store = useStore();
    const ENUMS = useEnums();
    const [opacity, setOpacity] = useState<number>(layer?.opacity ?? DEFAULT_OPACITY);
    const [shouldBeUsedInModelDraping, setShouldBeUsedInModelDraping] = useState<boolean>(
      layer?.shouldBeUsedInModelDraping ?? false
    );

    const filteredCatalogRoots: TreeRootSection[] = useMemo(
      () =>
        getAllowedTreeRootSections(store.userStore.isUserAdmin())
          .filter((rootSection) => LAYER_ROOTS_NAMES.includes(rootSection.id))
          .map((rootSection) => ({
            ...rootSection,
            predicate: (item: ILayerImage): boolean =>
              isPublished(item as unknown as Record<string, unknown>) &&
              rootSection.predicate(item),
          })),
      [store.userStore.user]
    );

    const isLayerDisabled = useCallback(
      (record: ILayerImage): boolean => {
        // The record holds the enum key of the product type, the uniqueness holds its real value
        const rasterRecord = record as LayerRasterRecordModelType;
        const productType = ENUMS[rasterRecord.productType as string]?.realValue;
        const isLayerExist =
          existingLayersUniqueness?.some((uniqueness) => {
            return (
              uniqueness.productId === rasterRecord.productId &&
              uniqueness.productType === productType
            );
          }) ?? false;
        return isLayerExist;
      },
      [existingLayersUniqueness, ENUMS]
    );

    const handleSelection = (selections: CatalogPickerSelection[]): void => {
      const basemapLayers = selections
        .map(({ layer: selectedLayer, capabilities }): BasemapLayerProps | undefined => {
          const source = toCatalogResourceSource(selectedLayer, capabilities);
          if (source === undefined) {
            return undefined;
          }
          return {
            id: layer?.id ?? uuidv4(),
            order: layer?.order,
            opacity,
            shouldBeUsedInModelDraping,
            source,
          };
        })
        .filter((basemapLayer): basemapLayer is BasemapLayerProps => basemapLayer !== undefined);
      onBasemapLayerSelected(basemapLayers);
    };

    const initialLayer =
      layer !== undefined && isResolvedCatalogSource(layer.source) ? layer.source.layer : undefined;

    return (
      <>
        {sourceType === SourceType.CATALOG_RESOURCE && (
          <CatalogPicker
            catalogsToFetch={CATALOGS_TO_FETCH}
            treeRootSections={filteredCatalogRoots}
            disableLayerPredicate={isLayerDisabled}
            layer={initialLayer}
            handleSelection={handleSelection}
            onClose={onClose}
          >
            <BasemapLayerSettings
              opacity={opacity}
              shouldBeUsedInModelDraping={shouldBeUsedInModelDraping}
              onOpacityChange={setOpacity}
              onModelDrapingChange={setShouldBeUsedInModelDraping}
            />
          </CatalogPicker>
        )}
      </>
    );
  }
);
