import React, { useEffect } from 'react';
import { useIntl } from 'react-intl';
import { Box } from '@map-colonies/react-components';
import { Checkbox, Slider, Typography } from '@map-colonies/react-core';
import { InfoTooltip } from '../info-tooltip/info-tooltip';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { useStore } from '../../models/RootStore';
import { MAX_OPACITY_PERCENT, MIN_OPACITY_PERCENT } from '../helpers/basemapLayerUtils';
import { IError } from '../helpers/errorUtils';

import './basemap-layer-settings.css';

export type BasemapLayerSettingsValues = Pick<
  BasemapLayerProps,
  'opacity' | 'shouldBeUsedInModelDraping'
>;

const MODEL_DRAPING_TOOLTIP_ID = 'basemap.composer.layers.model-draping.tooltip';
const MODEL_DRAPING_WARNING_CODE = 'basemap.composer.layers.model-draping.warning';

const MODEL_DRAPING_IMAGE_URL = 'assets/img/app/3d_model_drapping_lines_labels.gif';

export interface BasemapLayerSettingsProps {
  values: BasemapLayerSettingsValues;
  onChange: (values: BasemapLayerSettingsValues) => void;
  onErrors: (errors: IError[]) => void;
  /** A layer drawn on the map: while it is set, the settings being chosen are shown on it until the settings close */
  previewLayerId?: string;
}

export const BasemapLayerSettings: React.FC<BasemapLayerSettingsProps> = ({
  values,
  onChange,
  onErrors,
  previewLayerId,
}) => {
  const intl = useIntl();
  const { basemapsStore } = useStore();
  const opacityPercent = Math.round((values.opacity ?? 1) * 100);

  // The map goes back to the layer's own settings when these close: applied if saved, unchanged if not
  useEffect(() => {
    if (previewLayerId === undefined) {
      return;
    }
    return (): void => {
      basemapsStore.setLayerPreview(undefined);
    };
  }, [previewLayerId, basemapsStore]);

  return (
    <Box className="basemapLayerSettings">
      <Box className="basemapLayerOpacity">
        <Typography use="body2" className="basemapLayerOpacityLabel">
          {intl.formatMessage(
            { id: 'basemap.composer.layers.opacity-value' },
            { value: opacityPercent }
          )}
        </Typography>
        <Slider
          min={MIN_OPACITY_PERCENT}
          max={MAX_OPACITY_PERCENT}
          step={1}
          value={opacityPercent}
          onInput={(event): void => {
            const opacity = event.detail.value / 100;
            if (previewLayerId !== undefined) {
              basemapsStore.setLayerPreview({ layerId: previewLayerId, changes: { opacity } });
            }
            onChange({ ...values, opacity });
          }}
        />
      </Box>
      <Box className="basemapLayerDraping">
        <Checkbox
          label={intl.formatMessage({ id: 'basemap.composer.layers.model-draping' })}
          checked={values.shouldBeUsedInModelDraping ?? false}
          onChange={(event: React.ChangeEvent<HTMLInputElement>): void => {
            const { checked } = event.currentTarget;
            onChange({ ...values, shouldBeUsedInModelDraping: checked });
            onErrors(checked ? [{ level: 'warning', code: MODEL_DRAPING_WARNING_CODE }] : []);
          }}
        />
        <InfoTooltip
          className="basemapLayerDrapingInfoIcon"
          content={
            <Box className="basemapLayerDrapingTooltip">
              <img src={MODEL_DRAPING_IMAGE_URL} alt="" />
              {intl.formatMessage({ id: MODEL_DRAPING_TOOLTIP_ID })}
            </Box>
          }
        />
      </Box>
    </Box>
  );
};
