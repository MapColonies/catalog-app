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

const externalLayer = (id: string, order: number): unknown => ({
  id,
  order,
  opacity: 1,
  source: {
    type: SourceType.EXTERNAL,
    details: { protocol: 'XYZ', name: `External ${id}`, url: EXTERNAL_URL },
  },
});

const catalogLayer = (id: string, order: number, status: ResourceResolutionStatus): unknown => ({
  id,
  order,
  opacity: 1,
  source: {
    type: SourceType.CATALOG_RESOURCE,
    status,
    uniqueness: { productId: id.toUpperCase(), productType: 'OrthophotoBest' },
    ...(status === ResourceResolutionStatus.RESOLVED
      ? { layer: { id: `rec-${id}`, productName: `Catalog layer ${id}` } }
      : {}),
  },
});

const basemapWith = (layers: unknown[]): BasemapModelType =>
  ({ ...IMPORTED_BASEMAP, layers } as unknown as BasemapModelType);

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
    const { getByText, container } = renderPreview(IMPORTED_BASEMAP);

    expect(getByText('A rather long imported basemap name')).toBeTruthy();
    expect(container.querySelector('img')?.getAttribute('src')).toBe(THUMBNAIL_DATA_URL);
    expect(getByText('Layers (3)')).toBeTruthy();
    expect(getByText('OpenStreetMap Standard')).toBeTruthy();
  });

  it('keeps one line per layer, without the resource details the form shows', () => {
    const { queryByText, container } = renderPreview(IMPORTED_BASEMAP);

    expect(container.querySelectorAll('tbody tr')).toHaveLength(4);
    expect(queryByText('50%')).toBeNull();
    expect(queryByText('Opacity')).toBeNull();
    expect(queryByText('ORTHO_1')).toBeNull();
    expect(queryByText('OrthophotoBest')).toBeNull();
    expect(queryByText('Models coverage')).toBeNull();
    expect(queryByText(EXTERNAL_URL)).toBeNull();
  });

  it('frames the layers table the way the create form frames its grid', () => {
    const { container } = renderPreview(IMPORTED_BASEMAP);

    const grid = container.querySelector('.basemapImportPreviewGrid');
    expect(grid).toBeTruthy();
    expect(grid?.querySelector('table.basemapImportPreviewTable')).toBeTruthy();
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
    expect(headers).toEqual(['', 'Name', 'Source']);
    expect(container.querySelectorAll('tbody tr')).toHaveLength(4);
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

  it('colours every cell of an unresolved layer, and only that layer', () => {
    const { container, getByText, queryByText } = renderPreview(IMPORTED_BASEMAP);

    const unresolvedRows = container.querySelectorAll('tr.basemapImportPreviewRowUnresolved');
    expect(unresolvedRows).toHaveLength(2);
    expect(unresolvedRows[0].textContent).toContain('NOT_EXISTING_LAYER');
    expect(unresolvedRows[0].querySelectorAll('td')).toHaveLength(3);
    expect(unresolvedRows[1].classList.contains('basemapImportPreviewDetailsRow')).toBe(true);
    expect(unresolvedRows[1].textContent).toBe('Unresolved layer');
    expect(container.querySelectorAll('tbody tr')).toHaveLength(4);
    expect(queryByText(/Unresolved catalog resources/)).toBeNull();
    expect(queryByText('Status')).toBeNull();
    expect(queryByText('Unresolved')).toBeNull();
    expect(queryByText('Resolved')).toBeNull();
  });

  it('blocks Next while a catalog resource is unresolved, and says why, with Cancel still usable', () => {
    const { getByText } = renderPreview(IMPORTED_BASEMAP);

    const next = getByText('Next') as HTMLButtonElement;
    expect(next.disabled).toBe(true);
    expect(getByText('Cannot continue: 1 catalog resource(s) could not be resolved.')).toBeTruthy();
    userEvent.click(next);
    expect(navigation.replace).not.toHaveBeenCalled();

    expect((getByText('Cancel') as HTMLButtonElement).disabled).toBeFalsy();
  });

  it('counts every unresolved layer in the explanation', () => {
    const { getByText, container } = renderPreview(
      basemapWith([
        catalogLayer('a', 0, ResourceResolutionStatus.RESOLVED),
        catalogLayer('b', 1, ResourceResolutionStatus.UNRESOLVED),
        catalogLayer('c', 2, ResourceResolutionStatus.UNRESOLVED),
      ])
    );

    expect((getByText('Next') as HTMLButtonElement).disabled).toBe(true);
    expect(getByText('Cannot continue: 2 catalog resource(s) could not be resolved.')).toBeTruthy();
    expect(container.querySelectorAll('tr.basemapImportPreviewRowUnresolved')).toHaveLength(4);
    expect(container.querySelectorAll('.basemapImportPreviewDetailsRow')).toHaveLength(2);
  });

  it('notes the unresolved layers only', () => {
    const { getAllByText, container } = renderPreview(
      basemapWith([
        externalLayer('x', 0),
        catalogLayer('a', 1, ResourceResolutionStatus.RESOLVED),
        catalogLayer('b', 2, ResourceResolutionStatus.UNRESOLVED),
      ])
    );

    expect(getAllByText('Unresolved layer')).toHaveLength(1);
    const notes = container.querySelectorAll('.basemapImportPreviewDetailsRow');
    expect(notes).toHaveLength(1);
    expect(notes[0].classList.contains('basemapImportPreviewRowUnresolved')).toBe(true);
    expect(container.querySelectorAll('tbody tr')).toHaveLength(4);
  });

  it('blocks Next when every layer is unresolved', () => {
    const { getByText } = renderPreview(
      basemapWith([
        catalogLayer('a', 0, ResourceResolutionStatus.UNRESOLVED),
        catalogLayer('b', 1, ResourceResolutionStatus.UNRESOLVED),
      ])
    );

    expect((getByText('Next') as HTMLButtonElement).disabled).toBe(true);
  });

  it('keeps Next available when all catalog resources resolved', () => {
    const { getByText, queryByText, container } = renderPreview(
      basemapWith([
        catalogLayer('a', 0, ResourceResolutionStatus.RESOLVED),
        catalogLayer('b', 1, ResourceResolutionStatus.RESOLVED),
      ])
    );

    expect((getByText('Next') as HTMLButtonElement).disabled).toBe(false);
    expect(queryByText(/Cannot continue/)).toBeNull();
    expect(container.querySelectorAll('tr.basemapImportPreviewRowUnresolved')).toHaveLength(0);
    expect(queryByText('Unresolved layer')).toBeNull();
  });

  it('keeps Next available for a package of external layers only', () => {
    const { getByText } = renderPreview(
      basemapWith([externalLayer('x', 0), externalLayer('y', 1)])
    );

    expect((getByText('Next') as HTMLButtonElement).disabled).toBe(false);
  });

  it('keeps Next available for external layers alongside resolved catalog resources', () => {
    const { getByText } = renderPreview(
      basemapWith([externalLayer('x', 0), catalogLayer('a', 1, ResourceResolutionStatus.RESOLVED)])
    );

    expect((getByText('Next') as HTMLButtonElement).disabled).toBe(false);
  });

  it('blocks Next for external layers mixed with an unresolved catalog resource', () => {
    const { getByText } = renderPreview(
      basemapWith([
        externalLayer('x', 0),
        catalogLayer('a', 1, ResourceResolutionStatus.RESOLVED),
        catalogLayer('b', 2, ResourceResolutionStatus.UNRESOLVED),
      ])
    );

    expect((getByText('Next') as HTMLButtonElement).disabled).toBe(true);
  });

  it('presents everything read-only: no controls, no grid and no links', () => {
    const { container, getByText } = renderPreview(IMPORTED_BASEMAP);

    expect(container.querySelectorAll('input')).toHaveLength(0);
    expect(container.querySelectorAll('textarea')).toHaveLength(0);
    expect(container.querySelectorAll('select')).toHaveLength(0);
    expect(container.querySelectorAll('a')).toHaveLength(0);
    expect(container.querySelector('.ag-root')).toBeNull();
    expect(
      container.querySelector('.basemapImportPreviewBody')?.querySelectorAll('button')
    ).toHaveLength(0);
    expect(container.querySelectorAll('.panelActionsButtons button')).toHaveLength(2);
    expect(getByText('OpenStreetMap Standard').tagName).not.toBe('A');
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

  const ROLES_WARNING = (MESSAGES.en as Record<string, string>)[
    'basemap.import-preview.roles-warning'
  ];

  it.each<[string, boolean, boolean]>([
    ['only the main map role', true, false],
    ['only the preview map role', false, true],
    ['both roles, warning only once', true, true],
  ])('warns about a wide-ranging change with %s', (_case, isCurrent, isForPreview) => {
    const { container, getAllByText } = renderPreview({
      ...IMPORTED_BASEMAP,
      isCurrent,
      isForPreview,
    } as unknown as BasemapModelType);

    expect(getAllByText(ROLES_WARNING)).toHaveLength(1);
    const warning = container.querySelector('.basemapImportPreviewRolesWarning');
    expect(warning?.classList.contains('warning')).toBe(true);
    expect(warning?.querySelector('[data-icon], i')).toBeNull();

    const roles = container.querySelector('.basemapImportPreviewRoles');
    expect(roles?.firstElementChild).toBe(warning);
    expect(roles?.querySelectorAll('.basemapImportPreviewRole')).toHaveLength(2);
  });

  it('leaves the warning out when the import takes neither role', () => {
    const { queryByText, container } = renderPreview({
      ...IMPORTED_BASEMAP,
      isCurrent: false,
      isForPreview: false,
    } as unknown as BasemapModelType);

    expect(queryByText(ROLES_WARNING)).toBeNull();
    expect(container.querySelector('.basemapImportPreviewRolesWarning')).toBeNull();
  });

  it('warns without blocking Next', () => {
    const { getByText } = renderPreview({
      ...IMPORTED_BASEMAP,
      isCurrent: true,
      layers: [catalogLayer('a', 0, ResourceResolutionStatus.RESOLVED)],
    } as unknown as BasemapModelType);

    expect(getByText(ROLES_WARNING)).toBeTruthy();
    expect((getByText('Next') as HTMLButtonElement).disabled).toBe(false);
  });

  it('takes the same validated content on to the create form, without revalidating it', () => {
    const { getByText } = renderPreview(
      basemapWith([catalogLayer('a', 0, ResourceResolutionStatus.RESOLVED)])
    );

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
