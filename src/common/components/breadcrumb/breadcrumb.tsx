import React, { useLayoutEffect, useRef, useState } from 'react';
import { Button, Icon, Tooltip, Typography } from '@map-colonies/react-core';

import './breadcrumb.css';

const MIN_LABEL_WIDTH = 40;

export interface BreadcrumbProps {
  items: { key: string; label: string }[];
  onCrumbClick?: (key: string) => void;
}

export const Breadcrumb: React.FC<BreadcrumbProps> = ({ items, onCrumbClick }) => {
  const containerRef = useRef<HTMLElement>(null);
  const labelRefs = useRef<(HTMLSpanElement | null)[]>([]);
  // Crumbs are truncated in order, so knowing how many are truncated is enough.
  const [truncatedCount, setTruncatedCount] = useState(0);

  // Keeps the trail on one line: when it overflows, truncate crumbs from the first onward,
  // each down to MIN_LABEL_WIDTH before touching the next, so the latest crumbs stay readable.
  useLayoutEffect(() => {
    const container = containerRef.current;
    if (!container) {
      return;
    }

    const fitToWidth = (): void => {
      labelRefs.current.forEach((label) => {
        if (label) {
          label.style.maxWidth = '';
        }
      });

      let overflow = container.scrollWidth - container.clientWidth;
      let count = 0;
      labelRefs.current.forEach((label, index) => {
        if (!label || overflow <= 0) {
          return;
        }
        const naturalWidth = label.scrollWidth;
        const width = Math.max(MIN_LABEL_WIDTH, naturalWidth - overflow);
        if (width < naturalWidth) {
          label.style.maxWidth = `${width}px`;
          overflow -= naturalWidth - width;
          count = index + 1;
        }
      });
      setTruncatedCount(count);
    };

    fitToWidth();
    const observer = new ResizeObserver(fitToWidth);
    observer.observe(container);
    return (): void => {
      observer.disconnect();
    };
  }, [items]);

  return (
    <nav className="breadcrumb" ref={containerRef}>
      <Icon
        aria-hidden="true"
        icon={
          <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor" focusable="false">
            <circle cx="12" cy="12" r="8" />
          </svg>
        }
      />
      {items.map(({ key, label }, index) => {
        const labelElement = (
          <Typography
            tag="span"
            className="breadcrumbLabel"
            dir="auto"
            ref={(element: HTMLSpanElement | null): void => {
              labelRefs.current[index] = element;
            }}
          >
            {label}
          </Typography>
        );
        return (
          <React.Fragment key={key}>
            {index > 0 && (
              <Typography tag="span" className="breadcrumbSeparator" aria-hidden="true">
                /
              </Typography>
            )}
            <Tooltip content={label} align="top" open={index < truncatedCount ? undefined : false}>
              {index < items.length - 1 ? (
                <Button
                  type="button"
                  className="breadcrumbLink"
                  onClick={(): void => onCrumbClick?.(key)}
                >
                  {labelElement}
                </Button>
              ) : (
                <Typography tag="span" className="breadcrumbCurrent" aria-current="page">
                  {labelElement}
                </Typography>
              )}
            </Tooltip>
          </React.Fragment>
        );
      })}
    </nav>
  );
};
