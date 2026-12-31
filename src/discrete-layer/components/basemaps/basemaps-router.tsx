import React, { useEffect, useMemo } from 'react';
import { observer } from 'mobx-react';
import { IntlShape, useIntl } from 'react-intl';
import { useTheme } from '@map-colonies/react-core';
import { Box } from '@map-colonies/react-components';
import { getBasemapLayerName } from '@map-colonies/app-shared/basemap';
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
import { MonacoInitializer } from '../../../common/components/monaco';
import { SourceType } from '../../models/SourceTypeEnum';
import { RasterUniquenessProps } from '../../models/RasterUniquenessModelBase.props';
import { BasemapLayerProps } from '../../models/BasemapLayerModelBase.props';
import { CatalogResourceSourceModelType } from '../../models/CatalogResourceSourceModel';
import { useStore } from '../../models/RootStore';
import { isCatalogSource } from '../helpers/basemapLayerUtils';
import { BasemapsListPanel } from './basemaps-list.panel';
import { BasemapMapLayers } from './basemap-map-layers';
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
  };
  AddLayer: {
    sourceType: SourceType;
  };
  UpdateLayer: {
    layerId: string;
  };
};

type BasemapsRouteName = keyof BasemapsStackPanel;

type BasemapsRoute = {
  [Name in BasemapsRouteName]: RouteProp<BasemapsStackPanel, Name>;
}[BasemapsRouteName];

type BasemapsStore = ReturnType<typeof useStore>['basemapsStore'];

const findDraftLayer = (
  basemapsStore: BasemapsStore,
  layerId: string
): BasemapLayerProps | undefined => {
  return basemapsStore.draft?.layers.find((layer) => layer.id === layerId);
};

const getRouteLabel = (
  route: BasemapsRoute,
  intl: IntlShape,
  basemapsStore: BasemapsStore
): string => {
  switch (route.name) {
    case 'BasemapsList':
      return intl.formatMessage({ id: 'basemaps.panels.base-maps-list' });
    case 'BasemapImportPreview':
      return intl.formatMessage({ id: 'basemaps.panels.import-preview' });
    case 'BasemapComposer': {
      const { id, imported } = route.params;
      const basemap = imported
        ? basemapsStore.importedBasemap
        : basemapsStore.basemaps?.find((candidate) => candidate.id === id);
      return basemap?.name || intl.formatMessage({ id: 'basemaps.panels.compose-base-map' });
    }
    case 'AddLayer':
      return intl.formatMessage({ id: 'basemaps.panels.add-layer' });
    case 'UpdateLayer':
      return getBasemapLayerName(findDraftLayer(basemapsStore, route.params.layerId)?.source) ?? '';
    default: {
      const unhandled: never = route;
      return unhandled;
    }
  }
};

const BasemapsBreadcrumb: React.FC<StackHeaderProps> = observer(({ route, navigation }) => {
  const intl = useIntl();
  const { basemapsStore } = useStore();
  const { routes } = navigation.getState();
  const trail = routes.slice(0, routes.findIndex(({ key }) => key === route.key) + 1);

  return (
    <Box className="basemapsHeader">
      <Breadcrumb
        items={trail.map((item) => {
          const crumb = {
            key: item.key,
            label: getRouteLabel(item as BasemapsRoute, intl, basemapsStore),
          };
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
});

export type BasemapsPanelProps<T extends BasemapsRouteName> = StackScreenProps<
  BasemapsStackPanel,
  T
>;

const AddLayerPanel: React.FC<BasemapsPanelProps<'AddLayer'>> = observer(
  ({ navigation, route }) => {
    const { basemapsStore } = useStore();
    const layers = basemapsStore.draft?.layers;
    // The catalog layers already in the draft, which cannot be picked again
    const existingLayersUniqueness = useMemo((): RasterUniquenessProps[] => {
      return (layers ?? [])
        .filter((layer) => isCatalogSource(layer.source))
        .map((layer) => {
          return (layer.source as CatalogResourceSourceModelType)
            .uniqueness as RasterUniquenessProps;
        });
    }, [layers]);

    return (
      <PickLayerPanel
        sourceType={route.params.sourceType}
        existingLayersUniqueness={existingLayersUniqueness}
        onBasemapLayerSelected={basemapsStore.addDraftLayers}
        onClose={(): void => navigation.goBack()}
      />
    );
  }
);

const UpdateLayerPanel: React.FC<BasemapsPanelProps<'UpdateLayer'>> = observer(
  ({ navigation, route }) => {
    const { basemapsStore } = useStore();
    const layer = findDraftLayer(basemapsStore, route.params.layerId);

    return layer === undefined ? null : (
      <EditLayerPanel
        layer={layer}
        onLayerUpdated={basemapsStore.updateDraftLayer}
        onClose={(): void => navigation.goBack()}
      />
    );
  }
);

const Stack = createStackNavigator<BasemapsStackPanel>();

interface BasemapsRouterProps {
  // Called with true while the user is inside a nested panel, so the rest of the UI can be disabled
  setIsUiDisabled: (isDisabled: boolean) => void;
}

export const BasemapsRouter: React.FC<BasemapsRouterProps> = ({ setIsUiDisabled }) => {
  const theme = useTheme();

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
        <BasemapMapLayers />
        <MonacoInitializer />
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
