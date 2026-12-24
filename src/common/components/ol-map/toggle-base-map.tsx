import { Box } from '@map-colonies/react-components';
import { IconButton, Tooltip, useTheme } from '@map-colonies/react-core';

import './toggle-base-map.css';

interface ToggleBaseMapProps {
  enableLabel: string;
  disableLabel: string;
  isBaseMapVisible: boolean;
  onToggle: () => void;
}

export const ToggleBaseMap: React.FC<ToggleBaseMapProps> = (props) => {
  const theme = useTheme();

  return (
    <>
      <Box id="baseMap" className="ol-control">
        <Tooltip content={props.isBaseMapVisible ? props.enableLabel : props.disableLabel}>
          <IconButton
            type="button"
            className="showOnMapContainer mc-icon-Active-Layers"
            style={{ color: props.isBaseMapVisible ? theme.primary : theme.textIconOnBackground }}
            onClick={(): void => {
              props.onToggle();
            }}
          />
        </Tooltip>
      </Box>
    </>
  );
};
