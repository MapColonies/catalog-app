import React, { useEffect } from 'react';
import { useIntl } from 'react-intl';
import { Box } from '@map-colonies/react-components';
import { Checkbox, Slider, Typography } from '@map-colonies/react-core';
import { InfoTooltip } from '../info-tooltip/info-tooltip';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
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
}

export const BasemapLayerSettings: React.FC<BasemapLayerSettingsProps> = ({
  values,
  onChange,
  onErrors,
}) => {
  const intl = useIntl();
  const opacityPercent = Math.round((values.opacity ?? 1) * 100);

  useEffect(() => {
    const errors: IError[] =
      values.shouldBeUsedInModelDraping === true
        ? [{ level: 'warning', code: MODEL_DRAPING_WARNING_CODE }]
        : [];
    onErrors(errors);
  }, [values.shouldBeUsedInModelDraping]);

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
          min={0}
          max={100}
          step={1}
          value={opacityPercent}
          onInput={(event): void => {
            onChange({ ...values, opacity: event.detail.value / 100 });
          }}
        />
      </Box>
      <Box className="basemapLayerDraping">
        <Checkbox
          label={intl.formatMessage({ id: 'basemap.composer.layers.model-draping' })}
          checked={values.shouldBeUsedInModelDraping ?? false}
          onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
            onChange({ ...values, shouldBeUsedInModelDraping: event.currentTarget.checked })
          }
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
