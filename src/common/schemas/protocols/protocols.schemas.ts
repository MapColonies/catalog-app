/**
 * Schemas of the extras of imagery protocols, by protocol type. Source of truth is
 * `@map-colonies/react-components/schemas`; this module only states which protocol has one yet.
 */
import {
  createWmtsOptionsSchema,
  createWmsOptionsSchema,
  createXyzOptionsSchema,
} from '@map-colonies/react-components/schemas';
import { ImageryProtocolType } from '../../models/protocol-type.enum';
import { SchemaType } from '../zod/zod.proxy.types';

export interface ProtocolSchemaPolicy {
  allowUrlCredentials?: boolean;
}

type ProtocolSchemaRegistry = Partial<Record<ImageryProtocolType, SchemaType>>;

const buildRegistry = (allowUrlCredentials: boolean): ProtocolSchemaRegistry => {
  const registry = {
    [ImageryProtocolType.WMTS]: createWmtsOptionsSchema({ allowUrlCredentials }),
    [ImageryProtocolType.WMS]: createWmsOptionsSchema({ allowUrlCredentials }),
    [ImageryProtocolType.XYZ]: createXyzOptionsSchema({ allowUrlCredentials }),
  };
  return registry;
};

const registries = new Map<boolean, ProtocolSchemaRegistry>();

const getRegistry = (allowUrlCredentials: boolean): ProtocolSchemaRegistry => {
  const existing = registries.get(allowUrlCredentials);
  if (existing !== undefined) {
    return existing;
  }
  const registry = buildRegistry(allowUrlCredentials);
  registries.set(allowUrlCredentials, registry);
  return registry;
};

export const SUPPORTED_PROTOCOL_TYPES: ImageryProtocolType[] = Object.keys(
  getRegistry(false)
) as ImageryProtocolType[];

export const ALL_PROTOCOL_TYPES: ImageryProtocolType[] = Object.values(ImageryProtocolType);

export const getProtocolSchema = (
  type: ImageryProtocolType,
  { allowUrlCredentials = false }: ProtocolSchemaPolicy = {}
): SchemaType => {
  const schema = getRegistry(allowUrlCredentials)[type];
  if (schema === undefined) {
    throw new Error(`No schema for imagery protocol "${type}" yet`);
  }
  return schema;
};
