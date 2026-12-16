import type { ConversionFunction } from './types';
import { getPlaceValues } from './utils';

/**
 * https://developer.mozilla.org/en-US/docs/Web/CSS/place-self
 */
export const placeSelf: ConversionFunction = (value) => {
  const values = getPlaceValues(value.nodes);
  if (!values) {
    return [];
  }

  const [alignSelf, justifySelf = alignSelf] = values;

  return [
    { prop: 'align-self', value: alignSelf },
    { prop: 'justify-self', value: justifySelf },
  ];
};
