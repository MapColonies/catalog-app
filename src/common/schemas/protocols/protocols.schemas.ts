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

/** Decided by the validating party (e.g. a backend policy), never by the values being validated. */
export interface ProtocolSchemaPolicy {
  allowUrlCredentials?: boolean;
}

const buildRegistry = (
  allowUrlCredentials: boolean
): Partial<Record<ImageryProtocolType, SchemaType>> => ({
  [ImageryProtocolType.WMTS]: createWmtsOptionsSchema({ allowUrlCredentials }),
  [ImageryProtocolType.WMS]: createWmsOptionsSchema({ allowUrlCredentials }),
  [ImageryProtocolType.XYZ]: createXyzOptionsSchema({ allowUrlCredentials }),
});

/** Imagery protocols whose schema is already available; the rest are added one by one. */
export const SUPPORTED_PROTOCOL_TYPES: ImageryProtocolType[] = Object.keys(
  buildRegistry(false)
) as ImageryProtocolType[];

/** Every imagery protocol a layer may state, whether its schema is available yet or not. */
export const ALL_PROTOCOL_TYPES: ImageryProtocolType[] = Object.values(ImageryProtocolType);

export const getProtocolSchema = (
  type: ImageryProtocolType,
  { allowUrlCredentials = false }: ProtocolSchemaPolicy = {}
): SchemaType => {
  const schema = buildRegistry(allowUrlCredentials)[type];
  if (schema === undefined) {
    throw new Error(`No schema for imagery protocol "${type}" yet`);
  }
  return schema;
};
