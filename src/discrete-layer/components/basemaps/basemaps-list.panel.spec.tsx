import '../../../__mocks__/confEnvShim';
import React from 'react';
import { render, fireEvent, waitFor, RenderResult } from '@testing-library/react';
import { IntlProvider } from 'react-intl';
import MESSAGES from '../../../common/i18n';

/* eslint-disable */
jest.mock('@map-colonies/react-components', () => ({
  Box: ({ children, ...rest }: any) => <div {...rest}>{children}</div>,
  Proj: { WGS84: 'WGS84' },
}));
jest.mock('@map-colonies/react-core', () => {
  const React = require('react');
  const passThrough =
    (tag: string) =>
    ({ children, raised, outlined, icon, renderToPortal, fixed, focusOnOpen, ...rest }: any) =>
      React.createElement(tag, rest, children);
  return {
    Button: ({ children, raised, outlined, ...rest }: any) => (
      <button type="button" {...rest}>
        {children}
      </button>
    ),
    CircularProgress: ({ size, ...rest }: any) => <span data-testid="progress" {...rest} />,
    IconButton: ({ icon, ...rest }: any) => <button type="button" {...rest} />,
    List: passThrough('ul'),
    ListDivider: passThrough('li'),
    ListItem: passThrough('li'),
    ListItemGraphic: ({ icon }: any) => <span>{icon}</span>,
    ListItemMeta: passThrough('span'),
    ListItemPrimaryText: passThrough('span'),
    ListItemSecondaryText: passThrough('span'),
    ListItemText: passThrough('span'),
    Menu: passThrough('div'),
    MenuItem: passThrough('div'),
    MenuSurfaceAnchor: passThrough('div'),
    Tooltip: ({ children }: any) => children,
    Typography: ({ tag, children, ...rest }: any) =>
      React.createElement((tag as string) ?? 'span', rest, children),
  };
});
jest.mock('./basemap-map-layers.hook', () => ({
  useBasemapMapLayers: () => ({ addLayers: () => [], removeLayer: jest.fn() }),
}));
jest.mock('../../../common/components/tree/statuses/error', () => ({
  Error: () => <div />,
}));
jest.mock('../../../common/actions/entity.actions', () => ({
  BASEMAP_ENTITY: 'BASEMAP',
  BasemapAction: { makeDefault: 'makeDefault' },
  CRUDAction: { edit: 'edit' },
  GeneralAction: { export: 'export' },
}));

const mockNotify = jest.fn();
jest.mock('../snackbar/notification-queue', () => ({
  queue: { notify: (...args: any[]) => mockNotify(...args) },
}));

const mockValidateBasemapImport = jest.fn();
const mockStore: any = {
  actionDispatcherStore: { getEntityActionGroups: () => [] },
  discreteLayersStore: { serviceErrors: undefined, customValidationError: undefined },
  basemapsStore: {
    basemaps: [],
    shownBasemapId: undefined,
    shownBasemap: undefined,
    isImporting: false,
    isExporting: () => false,
    toggleBasemap: jest.fn(),
    exportBasemap: jest.fn(),
    makeDefaultBasemap: jest.fn(),
    validateBasemapImport: mockValidateBasemapImport,
  },
};
jest.mock('../../models', () => ({ useStore: () => mockStore }));
/* eslint-enable */

import { BasemapsListPanel } from './basemaps-list.panel';

const navigation = { navigate: jest.fn() };

const CONFIGURED_LIMIT_BYTES = 5 * 1024 * 1024;

const zipFile = (name = 'basemap.zip', sizeBytes = 1024): File => {
  const file = new File(['PK\u0003\u0004'], name, { type: 'application/zip' });
  Object.defineProperty(file, 'size', { value: sizeBytes });
  return file;
};

function renderPanel(): RenderResult {
  return render(
    <IntlProvider locale="en" messages={MESSAGES.en as Record<string, string>}>
      <BasemapsListPanel
        navigation={navigation as never}
        route={{ key: 'list', name: 'BasemapsList' } as never}
      />
    </IntlProvider>
  );
}

const selectFile = (container: HTMLElement, file: File): void => {
  const input = container.querySelector('.basemapImportFileInput') as HTMLInputElement;
  fireEvent.change(input, { target: { files: [file] } });
};

const errorsText = (container: HTMLElement): string =>
  container.querySelector('.basemapsListPanelErrors')?.textContent ?? '';

describe('BasemapsListPanel import', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockStore.basemapsStore.isImporting = false;
  });

  it('keeps the import label in place and overlays the spinner while validating', () => {
    const { container, rerender } = renderPanel();
    const label = container.querySelector('.basemapImportButtonLabel');
    expect(label?.textContent).toBe('Import');
    expect(container.querySelector('[data-testid="progress"]')).toBeNull();

    mockStore.basemapsStore.isImporting = true;
    rerender(
      <IntlProvider locale="en" messages={MESSAGES.en as Record<string, string>}>
        <BasemapsListPanel
          navigation={navigation as never}
          route={{ key: 'list', name: 'BasemapsList' } as never}
        />
      </IntlProvider>
    );

    const button = container.querySelector('.basemapImportButton') as HTMLButtonElement;
    expect(container.querySelector('.basemapImportButtonLabel')?.textContent).toBe('Import');
    expect(button.querySelector('[data-testid="progress"]')).not.toBeNull();
    expect(button.disabled).toBe(true);
    expect(button.classList.contains('basemapImportButtonBusy')).toBe(true);
  });

  it('ignores a file selected while an import is already running', () => {
    mockStore.basemapsStore.isImporting = true;
    const { container } = renderPanel();

    selectFile(container, zipFile());

    expect(mockValidateBasemapImport).not.toHaveBeenCalled();
  });

  it('reports a package over the configured limit inline, without calling the service', () => {
    const { container } = renderPanel();

    selectFile(container, zipFile('huge.zip', CONFIGURED_LIMIT_BYTES + 1));

    expect(mockValidateBasemapImport).not.toHaveBeenCalled();
    expect(errorsText(container)).toContain('The selected file is larger than the 5MB limit.');
    expect(errorsText(container)).toContain('Import failed');
    expect(mockNotify).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
  });

  it('accepts a package exactly at the configured limit', () => {
    mockValidateBasemapImport.mockResolvedValueOnce(undefined);
    const { container } = renderPanel();

    selectFile(container, zipFile('exact.zip', CONFIGURED_LIMIT_BYTES));

    expect(mockValidateBasemapImport).toHaveBeenCalledTimes(1);
    expect(errorsText(container)).toBe('');
  });

  it('reports a validation failure inline and keeps the list usable', async () => {
    mockValidateBasemapImport.mockRejectedValueOnce(
      new Error('the uploaded file is not a valid ZIP archive')
    );
    const { container } = renderPanel();

    selectFile(container, zipFile('invalid.zip'));

    await waitFor(() =>
      expect(errorsText(container)).toContain('the uploaded file is not a valid ZIP archive')
    );
    expect(mockNotify).not.toHaveBeenCalled();
    expect(navigation.navigate).not.toHaveBeenCalled();
    expect(container.querySelector('.basemapsList')).not.toBeNull();
    expect((container.querySelector('.basemapImportFileInput') as HTMLInputElement).value).toBe('');
  });

  it('clears the previous error when a new import starts, and opens the preview on success', async () => {
    mockValidateBasemapImport.mockRejectedValueOnce(new Error('broken package'));
    const { container } = renderPanel();

    selectFile(container, zipFile('invalid.zip'));
    await waitFor(() => expect(errorsText(container)).toContain('broken package'));

    mockValidateBasemapImport.mockResolvedValueOnce(undefined);
    selectFile(container, zipFile('good.zip'));

    await waitFor(() => expect(navigation.navigate).toHaveBeenCalledWith('BasemapImportPreview'));
    expect(errorsText(container)).toBe('');
  });
});
