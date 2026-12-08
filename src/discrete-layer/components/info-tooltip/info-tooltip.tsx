import React from 'react';
import { Icon, Tooltip } from '@map-colonies/react-core';

import './info-tooltip.css';

interface InfoTooltipProps {
  content: React.ReactNode;
  className?: string;
}

export const InfoTooltip: React.FC<InfoTooltipProps> = ({ content, className }) => {
  return (
    <Tooltip content={content}>
      <Icon
        className={`infoTooltipIcon ${className ?? ''}`}
        icon={{ icon: 'info', size: 'xsmall' }}
      />
    </Tooltip>
  );
};
