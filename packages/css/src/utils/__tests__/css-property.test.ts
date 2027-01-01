import { addUnitIfNeeded } from '../css-property';

describe('addUnitIfNeeded', () => {
  it('should append px to a number for a length property', () => {
    expect(addUnitIfNeeded('width', 2)).toBe('2px');
  });

  it.each(['aspectRatio', 'scale', 'WebkitBoxFlex', 'MozBoxFlex', 'msFlex', 'WebkitLineClamp'])(
    'should not append px to %s',
    (property) => {
      expect(addUnitIfNeeded(property, 2)).toBe('2');
    }
  );
});
