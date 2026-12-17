import React, { useCallback, useMemo, useState } from 'react';
import { useFormik } from 'formik';
import { v4 as uuidv4 } from 'uuid';
import { observer } from 'mobx-react';
import { PanelActions } from '../../../common/components/panel-actions/panel-actions';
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
import { toCatalogResourceSource } from '../helpers/basemapLayerUtils';
import { RecordType } from '../../models/RecordTypeEnum';
import { useStore } from '../../models/RootStore';
import { CatalogPicker, CatalogPickerSelection } from '../catalog-picker/catalog-picker';
import { SourceType } from '../../models/SourceTypeEnum';
import { IError } from '../helpers/errorUtils';

import { BasemapLayerSettings, BasemapLayerSettingsValues } from './basemap-layer-settings';
import { ExternalLayerPanel } from './external/external-layer.panel';

const LAYER_ROOTS_NAMES: TreeRootName[] = ['catalog', 'bests'];

const DEFAULT_OPACITY = 1;

const CATALOGS_TO_FETCH = [RecordType.RECORD_RASTER];

interface PickLayerPanelProps {
  sourceType: SourceType;
  existingLayersUniqueness?: RasterUniquenessProps[];
  onBasemapLayerSelected: (layers: BasemapLayerProps[]) => void;
  onClose: () => void;
}

export const PickLayerPanel: React.FC<PickLayerPanelProps> = observer(
  ({ sourceType, existingLayersUniqueness, onBasemapLayerSelected, onClose }) => {
    const store = useStore();
    const ENUMS = useEnums();
    const [settingsErrors, setSettingsErrors] = useState<IError[]>([]);
    const formik = useFormik<BasemapLayerSettingsValues>({
      initialValues: { opacity: DEFAULT_OPACITY, shouldBeUsedInModelDraping: false },
      onSubmit: (): void => undefined,
    });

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
          const source = toCatalogResourceSource(selectedLayer, capabilities, ENUMS);
          if (source === undefined) {
            return undefined;
          }
          return {
            id: uuidv4(),
            order: undefined,
            ...formik.values,
            source,
          };
        })
        .filter((basemapLayer): basemapLayer is BasemapLayerProps => basemapLayer !== undefined);
      onBasemapLayerSelected(basemapLayers);
    };

    return (
      <>
        {sourceType === SourceType.CATALOG_RESOURCE && (
          <CatalogPicker
            catalogsToFetch={CATALOGS_TO_FETCH}
            treeRootSections={filteredCatalogRoots}
            disableLayerPredicate={isLayerDisabled}
          >
            {{
              children: (
                <BasemapLayerSettings
                  values={formik.values}
                  onChange={(values): void => {
                    void formik.setValues(values);
                  }}
                  onErrors={setSettingsErrors}
                />
              ),
              footer: (selections): React.ReactNode => (
                <PanelActions
                  errors={settingsErrors}
                  preserveErrorsPlace
                  primaryLabelId="general.ok-btn.text"
                  isPrimaryDisabled={selections.length === 0}
                  onPrimary={(): void => {
                    handleSelection(selections);
                    onClose();
                  }}
                  onCancel={onClose}
                />
              ),
            }}
          </CatalogPicker>
        )}
        {sourceType === SourceType.EXTERNAL && (
          <ExternalLayerPanel
            onClick={(basemapLayer): void => {
              onBasemapLayerSelected([basemapLayer]);
            }}
            onClose={onClose}
          />
        )}
      </>
    );
  }
);
