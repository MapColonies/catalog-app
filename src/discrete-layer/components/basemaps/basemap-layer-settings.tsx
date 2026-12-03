import React from 'react';
import { useIntl } from 'react-intl';
import { Box } from '@map-colonies/react-components';
import { Checkbox, Slider, Typography } from '@map-colonies/react-core';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';

import './basemap-layer-settings.css';

export type BasemapLayerSettingsValues = Pick<
  BasemapLayerProps,
  'opacity' | 'shouldBeUsedInModelDraping'
>;

export interface BasemapLayerSettingsProps {
  values: BasemapLayerSettingsValues;
  onChange: (values: BasemapLayerSettingsValues) => void;
}

export const BasemapLayerSettings: React.FC<BasemapLayerSettingsProps> = ({ values, onChange }) => {
  const intl = useIntl();
  const opacityPercent = Math.round((values.opacity ?? 1) * 100);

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
      <Checkbox
        label={intl.formatMessage({ id: 'basemap.composer.layers.model-draping' })}
        checked={values.shouldBeUsedInModelDraping ?? false}
        onChange={(event: React.ChangeEvent<HTMLInputElement>): void =>
          onChange({ ...values, shouldBeUsedInModelDraping: event.currentTarget.checked })
        }
      />
    </Box>
  );
};
