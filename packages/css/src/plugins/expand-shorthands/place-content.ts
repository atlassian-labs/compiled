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
  if (!justifyContent && alignContent.split(' ').some((word) => ['left', 'right'].includes(word))) {
    // The spec says that if we use a single value and its invalid in one
    // of the two longform properties it should be invalidated.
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
