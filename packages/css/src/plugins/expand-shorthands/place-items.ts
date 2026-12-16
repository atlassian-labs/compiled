import type { ConversionFunction } from './types';
import { getPlaceValues } from './utils';

/**
 * https://developer.mozilla.org/en-US/docs/Web/CSS/place-items
 */
export const placeItems: ConversionFunction = (value) => {
  const values = getPlaceValues(value.nodes, { allowLegacy: true });
  if (!values) {
    return [];
  }

  const [alignItems, justifyItems = alignItems] = values;

  return [
    { prop: 'align-items', value: alignItems },
    { prop: 'justify-items', value: justifyItems },
  ];
};
