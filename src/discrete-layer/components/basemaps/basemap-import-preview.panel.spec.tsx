import '../../../__mocks__/confEnvShim';
import React from 'react';
import { render, RenderResult } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { IntlProvider } from 'react-intl';
import MESSAGES from '../../../common/i18n';
import { BasemapModelType } from '../../models/BasemapModel';
import { SourceType } from '../../models/SourceTypeEnum';
import { ResourceResolutionStatus } from '../../models/ResourceResolutionStatusEnum';

/* eslint-disable */
jest.mock('@map-colonies/react-components', () => ({
  Box: ({ children, ...rest }: any) => <div {...rest}>{children}</div>,
  Proj: { WGS84: 'WGS84' },
}));
jest.mock('@map-colonies/react-core', () => ({
  Icon: ({ icon }: any) => <i data-icon={icon} />,
  IconButton: (props: any) => <button type="button" {...props} />,
  Button: ({ children, raised, outlined, ...rest }: any) => (
    <button type="button" {...rest}>
      {children}
    </button>
  ),
  Typography: ({ tag, children, ...rest }: any) =>
    // eslint-disable-next-line @typescript-eslint/no-unsafe-member-access
    require('react').createElement((tag as string) ?? 'span', rest, children),
}));
jest.mock('../helpers/layersUtils', () => ({
  buildRasterLayerFromRecord: jest.fn(),
  getLinksArrWithTokens: jest.fn(),
  withTokenParam: jest.fn(),
}));

const mockClearImportedBasemap = jest.fn();
let mockStoredImport: unknown;
jest.mock('../../models', () => ({
  ...jest.requireActual('../../models/SourceTypeEnum'),
  useStore: () => ({
    discreteLayersStore: { serviceErrors: undefined, customValidationError: undefined },
    basemapsStore: {
      get importedBasemap() {
        return mockStoredImport;
      },
      clearImportedBasemap: mockClearImportedBasemap,
    },
  }),
}));
/* eslint-enable */

import { BasemapImportPreview } from './basemap-import-preview.panel';

const EXTERNAL_URL =
  'https://tile.openstreetmap.org/a-very-long-external-service-url/{z}/{x}/{y}.png';
const THUMBNAIL_DATA_URL = 'data:image/png;base64,aW1wb3J0ZWQ=';

const IMPORTED_BASEMAP = {
  id: 'DUMMY',
  name: 'A rather long imported basemap name',
  isCurrent: true,
  isForPreview: false,
  thumbnail: { url: THUMBNAIL_DATA_URL },
  layers: [
    {
      id: 'l-external',
      order: 1,
      opacity: 0.5,
      source: {
        type: SourceType.EXTERNAL,
        details: { protocol: 'XYZ', name: 'OpenStreetMap Standard', url: EXTERNAL_URL },
      },
    },
    {
      id: 'l-resolved',
      order: 0,
      opacity: 1,
      shouldBeUsedInModelDraping: true,
      source: {
        type: SourceType.CATALOG_RESOURCE,
        status: ResourceResolutionStatus.RESOLVED,
        uniqueness: { productId: 'ORTHO_1', productType: 'OrthophotoBest' },
        layer: { id: 'rec-1', productName: 'Resolved catalog layer' },
      },
    },
    {
      id: 'l-unresolved',
      order: 2,
      opacity: 1,
      source: {
        type: SourceType.CATALOG_RESOURCE,
        status: ResourceResolutionStatus.UNRESOLVED,
        uniqueness: { productId: 'NOT_EXISTING_LAYER', productType: 'OrthophotoBest' },
      },
    },
  ],
} as unknown as BasemapModelType;

const navigation = {
  replace: jest.fn(),
  goBack: jest.fn(),
};

function renderPreview(importedBasemap?: BasemapModelType): RenderResult {
  mockStoredImport = importedBasemap;
  return render(
    <IntlProvider locale="en" messages={MESSAGES.en as Record<string, string>}>
      <BasemapImportPreview
        navigation={navigation as never}
        route={{ key: 'preview', name: 'BasemapImportPreview' } as never}
      />
    </IntlProvider>
  );
}

describe('BasemapImportPreview', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('shows the imported basemap content', () => {
    const { getByText, getAllByText, container } = renderPreview(IMPORTED_BASEMAP);

    expect(getByText('A rather long imported basemap name')).toBeTruthy();
    expect(container.querySelector('img')?.getAttribute('src')).toBe(THUMBNAIL_DATA_URL);
    expect(getByText('Layers (3)')).toBeTruthy();
    expect(getByText('ORTHO_1')).toBeTruthy();
    expect(getAllByText('OrthophotoBest')).toHaveLength(2);
    expect(getByText('50%')).toBeTruthy();
    expect(getByText('Models coverage')).toBeTruthy();
  });

  it('drops the field titles the editable form carries', () => {
    const { queryByText } = renderPreview(IMPORTED_BASEMAP);

    expect(queryByText('Basemap name')).toBeNull();
    expect(queryByText('Comprehensive change')).toBeNull();
  });

  it('presents the layers as a table with column headers', () => {
    const { container } = renderPreview(IMPORTED_BASEMAP);

    const headers = Array.from(container.querySelectorAll('thead th')).map(
      (node) => node.textContent
    );
    expect(headers).toEqual(['', 'Name', 'Source', 'Opacity', 'Status']);
    expect(container.querySelectorAll('tbody tr')).toHaveLength(6);
  });

  it('lists the layers by their imported order', () => {
    const { container } = renderPreview(IMPORTED_BASEMAP);

    const names = Array.from(container.querySelectorAll('.basemapImportPreviewCellName span')).map(
      (node) => node.textContent
    );
    expect(names).toEqual([
      'Resolved catalog layer',
      'OpenStreetMap Standard',
      'NOT_EXISTING_LAYER',
    ]);
  });

  it('marks the unresolved catalog resources, and only those', () => {
    const { container, getByText, getAllByText } = renderPreview(IMPORTED_BASEMAP);

    const unresolvedRows = container.querySelectorAll('.basemapImportPreviewRowUnresolved');
    expect(unresolvedRows).toHaveLength(1);
    expect(unresolvedRows[0].textContent).toContain('NOT_EXISTING_LAYER');
    expect(getByText('Unresolved')).toBeTruthy();
    expect(getAllByText('Resolved')).toHaveLength(2);
    expect(getByText('Unresolved catalog resources: 1')).toBeTruthy();
  });

  it('presents everything read-only: no controls, no grid and no links', () => {
    const { container, getByText } = renderPreview(IMPORTED_BASEMAP);

    expect(container.querySelectorAll('input')).toHaveLength(0);
    expect(container.querySelectorAll('textarea')).toHaveLength(0);
    expect(container.querySelectorAll('select')).toHaveLength(0);
    expect(container.querySelectorAll('a')).toHaveLength(0);
    expect(container.querySelector('.ag-root')).toBeNull();
    expect(container.querySelectorAll('button')).toHaveLength(2);
    expect(getByText(EXTERNAL_URL).tagName).not.toBe('A');
  });

  it('places the role assignments beside the thumbnail', () => {
    const { container } = renderPreview(IMPORTED_BASEMAP);

    const header = container.querySelector('.basemapImportPreviewHeader');
    expect(header?.children).toHaveLength(2);
    expect(header?.children[0].classList.contains('basemapImportPreviewThumbnail')).toBe(true);
    expect(header?.children[1].classList.contains('basemapImportPreviewRoles')).toBe(true);

    const roles = container.querySelectorAll('.basemapImportPreviewRole');
    expect(roles).toHaveLength(2);
    expect(roles[0].classList.contains('basemapImportPreviewRoleOn')).toBe(true);
    expect(roles[1].classList.contains('basemapImportPreviewRoleOn')).toBe(false);
  });

  it('takes the same validated content on to the create form, without revalidating it', () => {
    const { getByText } = renderPreview(IMPORTED_BASEMAP);

    userEvent.click(getByText('Next'));

    expect(navigation.replace).toHaveBeenCalledWith('BasemapComposer', {
      id: undefined,
      imported: true,
    });
    expect(mockClearImportedBasemap).not.toHaveBeenCalled();
  });

  it('drops the import and returns to the list on cancel', () => {
    const { getByText } = renderPreview(IMPORTED_BASEMAP);

    userEvent.click(getByText('Cancel'));

    expect(mockClearImportedBasemap).toHaveBeenCalledTimes(1);
    expect(navigation.goBack).toHaveBeenCalledTimes(1);
    expect(navigation.replace).not.toHaveBeenCalled();
  });

  it('renders nothing when there is no validated import to preview', () => {
    const { container } = renderPreview();

    expect(container.firstChild).toBeNull();
  });
});
