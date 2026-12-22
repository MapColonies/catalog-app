import React, { useEffect, useMemo } from 'react';
import { IntlShape, useIntl } from 'react-intl';
import { useTheme } from '@map-colonies/react-core';
import { Box, NO_BASEMAP_ID } from '@map-colonies/react-components';
import {
  DefaultTheme,
  NavigationIndependentTree,
  NavigationContainer,
  createStackNavigator,
  RouteProp,
  StackHeaderProps,
  StackScreenProps,
} from '../../../common/navigation/react-navigation.proxy';
import { Breadcrumb } from '../../../common/components/breadcrumb/breadcrumb';
import { SourceType } from '../../models/SourceTypeEnum';
import { RasterUniquenessProps } from '../../models/RasterUniquenessModelBase.props';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { getBasemapLayerName } from '../helpers/basemapLayerUtils';
import { BasemapsListPanel } from './basemaps-list.panel';
import { PickLayerPanel } from './pick-layer.panel';
import { EditLayerPanel } from './edit-layer.panel';
import { BasemapImportPreview } from './basemap-import-preview.panel';
import { useStore } from '../../models';
import { BasemapComposer } from './composer/basemap-composer.panel';
import { useMapViewer } from '../map-container/cesium-map-viewer.bridge';

import './basemaps-router.css';

type BasemapsStackPanel = {
  BasemapsList: undefined;
  BasemapImportPreview: undefined;
  BasemapComposer: {
    id?: string;
    imported?: boolean;
    name?: string;
  };
  AddLayer: {
    sourceType: SourceType;
    existingLayersUniqueness?: RasterUniquenessProps[];
    onBasemapLayerSelected: (layers: BasemapLayerProps[]) => void;
  };
  UpdateLayer: {
    layer: BasemapLayerProps;
    onLayerUpdated: (layer: BasemapLayerProps) => void;
  };
};

type BasemapsRouteName = keyof BasemapsStackPanel;

type BasemapsRoute = {
  [Name in BasemapsRouteName]: RouteProp<BasemapsStackPanel, Name>;
}[BasemapsRouteName];

const getRouteLabel = (route: BasemapsRoute, intl: IntlShape): string => {
  switch (route.name) {
    case 'BasemapsList':
      return intl.formatMessage({ id: 'basemaps.panels.base-maps-list' });
    case 'BasemapImportPreview':
      return intl.formatMessage({ id: 'basemaps.panels.import-preview' });
    case 'BasemapComposer':
      return route.params.name || intl.formatMessage({ id: 'basemaps.panels.compose-base-map' });
    case 'AddLayer':
      return intl.formatMessage({ id: 'basemaps.panels.add-layer' });
    case 'UpdateLayer':
      return getBasemapLayerName(route.params.layer.source) ?? '';
    default: {
      const unhandled: never = route;
      return unhandled;
    }
  }
};

const BasemapsBreadcrumb: React.FC<StackHeaderProps> = ({ route, navigation }) => {
  const intl = useIntl();
  const { routes } = navigation.getState();
  const trail = routes.slice(0, routes.findIndex(({ key }) => key === route.key) + 1);

  return (
    <Box className="basemapsHeader">
      <Breadcrumb
        items={trail.map((item) => {
          const crumb = { key: item.key, label: getRouteLabel(item as BasemapsRoute, intl) };
          return crumb;
        })}
        onCrumbClick={(key): void => {
          const target = trail.find((item) => item.key === key);
          if (target) {
            navigation.popTo(target.name, target.params as never);
          }
        }}
      />
    </Box>
  );
};

export type BasemapsPanelProps<T extends BasemapsRouteName> = StackScreenProps<
  BasemapsStackPanel,
  T
>;

const AddLayerPanel: React.FC<BasemapsPanelProps<'AddLayer'>> = ({ navigation, route }) => (
  <PickLayerPanel
    sourceType={route.params.sourceType}
    existingLayersUniqueness={route.params.existingLayersUniqueness}
    onBasemapLayerSelected={route.params.onBasemapLayerSelected}
    onClose={(): void => navigation.goBack()}
  />
);

const UpdateLayerPanel: React.FC<BasemapsPanelProps<'UpdateLayer'>> = ({ navigation, route }) => (
  <EditLayerPanel
    layer={route.params.layer}
    onLayerUpdated={route.params.onLayerUpdated}
    onClose={(): void => navigation.goBack()}
  />
);

const Stack = createStackNavigator<BasemapsStackPanel>();

interface BasemapsRouterProps {
  // Called with true while the user is inside a nested panel, so the rest of the UI can be disabled
  setIsUiDisabled: (isDisabled: boolean) => void;
}

export const BasemapsRouter: React.FC<BasemapsRouterProps> = ({ setIsUiDisabled }) => {
  const theme = useTheme();
  const mapViewer = useMapViewer();
  const store = useStore();

  // While the router is mounted (base maps management) the map shows no base map,
  // on leaving it the base map that is currently marked as current (after any changes made here) is restored
  useEffect(() => {
    mapViewer?.layersManager?.setBaseMapById(NO_BASEMAP_ID);
    return (): void => {
      const currentBasemap = store.basemapsStore.basemaps?.find(
        (basemap) => basemap.isCurrent === true
      );
      mapViewer?.layersManager?.setBaseMapById(currentBasemap?.id ?? NO_BASEMAP_ID);
    };
  }, [mapViewer, store]);

  // The user may leave the router only from the base maps list panel
  useEffect(() => {
    return (): void => setIsUiDisabled(false);
  }, [setIsUiDisabled]);

  const navigationTheme = useMemo(
    () => ({
      ...DefaultTheme,
      colors: {
        ...DefaultTheme.colors,
        background: theme.custom?.GC_ALTERNATIVE_SURFACE as string,
      },
    }),
    [theme]
  );

  return (
    <NavigationIndependentTree>
      <Box className="basemapsRouterContainer">
        <NavigationContainer
          documentTitle={{ enabled: false }}
          theme={navigationTheme}
          onStateChange={(state): void => {
            const currentRoute = state?.routes[state.index];
            setIsUiDisabled(currentRoute !== undefined && currentRoute.name !== 'BasemapsList');
          }}
        >
          <Stack.Navigator
            initialRouteName="BasemapsList"
            screenOptions={{
              header: (props): React.ReactNode => <BasemapsBreadcrumb {...props} />,
            }}
          >
            <Stack.Screen name="BasemapsList" component={BasemapsListPanel} />
            <Stack.Screen name="BasemapImportPreview" component={BasemapImportPreview} />
            <Stack.Screen name="BasemapComposer" component={BasemapComposer} />
            <Stack.Screen name="AddLayer" component={AddLayerPanel} />
            <Stack.Screen name="UpdateLayer" component={UpdateLayerPanel} />
          </Stack.Navigator>
        </NavigationContainer>
      </Box>
    </NavigationIndependentTree>
  );
};
