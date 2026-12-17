import { IBaseMaps, useCesiumMap } from '@map-colonies/react-components';
import { useLayoutEffect, useRef } from 'react';
import { TabViews } from '../../views/tab-views';

interface BasemapSwitcherProps {
  activeTabView: TabViews;
  baseMaps: IBaseMaps;
}

export const BasemapSwitcher: React.FC<BasemapSwitcherProps> = (props) => {
  const mapViewer = useCesiumMap();
  const isManaging = props.activeTabView === TabViews.BASEMAPS_MANAGEMENT;
  const wasManaging = useRef<boolean>();

  useLayoutEffect(() => {
    // react-components installs the new current map in a passive effect, but does not
    // remove the previous imagery on collection changes (including the None fallback).
    // Clear first, without remounting Cesium or touching non-basemap layers. While
    // managing basemaps, the list owns its preview imagery and its cleanup instead.
    if (!isManaging || wasManaging.current !== true) {
      mapViewer.layersManager?.removeBaseMapLayers();
    }
    wasManaging.current = isManaging;
  }, [mapViewer, isManaging, props.baseMaps]);
  return <></>;
};
