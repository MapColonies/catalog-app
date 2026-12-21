import React, { useMemo } from 'react';
import { IntlShape, useIntl } from 'react-intl';
import { useTheme } from '@map-colonies/react-core';
import { Box } from '@map-colonies/react-components';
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
import { BasemapComposer } from './composer/basemap-composer.panel';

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

const AddLayerPanel: React.FC<BasemapsPanelProps<'AddLayer'>> = ({ navigation, route }) => {
  return (
    <PickLayerPanel
      sourceType={route.params.sourceType}
      existingLayersUniqueness={route.params.existingLayersUniqueness}
      onBasemapLayerSelected={route.params.onBasemapLayerSelected}
      onClose={(): void => navigation.goBack()}
    />
  );
};

const UpdateLayerPanel: React.FC<BasemapsPanelProps<'UpdateLayer'>> = ({ navigation, route }) => {
  return (
    <EditLayerPanel
      layer={route.params.layer}
      onLayerUpdated={route.params.onLayerUpdated}
      onClose={(): void => navigation.goBack()}
    />
  );
};

const Stack = createStackNavigator<BasemapsStackPanel>();

export const BasemapsRouter: React.FC = () => {
  const theme = useTheme();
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
        <NavigationContainer documentTitle={{ enabled: false }} theme={navigationTheme}>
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
