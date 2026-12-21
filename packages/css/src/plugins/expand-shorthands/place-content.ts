import type { ConversionFunction } from './types';
import { getPlaceValues } from './utils';

/**
 * https://developer.mozilla.org/en-US/docs/Web/CSS/place-content
 */
export const placeContent: ConversionFunction = (value) => {
  const values = getPlaceValues(value.nodes);
  if (!values) {
    return [];
  }

  const [alignContent, justifyContent] = values;
  if (alignContent.split(' ').some((word) => ['left', 'right'].includes(word))) {
    // left and right are invalid for align-content, even with explicit justification.
    // Reject the whole shorthand so we don't leave a partially valid declaration.
    // See: https://developer.mozilla.org/en-US/docs/Web/CSS/place-content
    return [];
  }

  return [
    { prop: 'align-content', value: alignContent },
    {
      prop: 'justify-content',
      value:
        justifyContent || (alignContent.split(' ').includes('baseline') ? 'start' : alignContent),
    },
  ];
};
