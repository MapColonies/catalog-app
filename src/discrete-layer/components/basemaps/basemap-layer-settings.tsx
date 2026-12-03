import React from 'react';
import { useIntl } from 'react-intl';
import { Box } from '@map-colonies/react-components';
import { Checkbox, Slider, Typography } from '@map-colonies/react-core';

import './basemap-layer-settings.css';

export interface BasemapLayerSettingsProps {
  opacity: number;
  shouldBeUsedInModelDraping: boolean;
  onOpacityChange: (opacity: number) => void;
  onModelDrapingChange: (shouldBeUsedInModelDraping: boolean) => void;
}

export const BasemapLayerSettings: React.FC<BasemapLayerSettingsProps> = ({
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
        <Slider
          discrete
          min={0}
          max={100}
          step={1}
          value={opacityPercent}
          onInput={(event): void => {
            onOpacityChange(event.detail.value / 100);
          }}
        />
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
