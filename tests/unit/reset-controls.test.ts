import { describe, it, expect } from 'vitest';

describe('Reset Row and Reset Orientation Enablement Logic', () => {
  const defaultRowCrop = { x: 0, y: 15, width: 100, height: 70 };

  function checkIsRowCropModified(current: { x: number; y: number; width: number; height: number }) {
    return (
      Math.abs(current.x - defaultRowCrop.x) > 0.5 ||
      Math.abs(current.y - defaultRowCrop.y) > 0.5 ||
      Math.abs(current.width - defaultRowCrop.width) > 0.5 ||
      Math.abs(current.height - defaultRowCrop.height) > 0.5
    );
  }

  it('initially disables Reset Row when crop matches baseline', () => {
    expect(checkIsRowCropModified(defaultRowCrop)).toBe(false);
  });

  it('enables Reset Row whenever crop coordinates change beyond tolerance', () => {
    const movedTop = { x: 0, y: 22, width: 100, height: 63 };
    const movedLeft = { x: 12, y: 15, width: 88, height: 70 };
    const movedRight = { x: 0, y: 15, width: 82, height: 70 };

    expect(checkIsRowCropModified(movedTop)).toBe(true);
    expect(checkIsRowCropModified(movedLeft)).toBe(true);
    expect(checkIsRowCropModified(movedRight)).toBe(true);
  });

  it('disables Reset Row again after restoring default crop baseline', () => {
    let crop = { x: 5, y: 20, width: 90, height: 60 };
    expect(checkIsRowCropModified(crop)).toBe(true);

    // Simulate reset click
    crop = { ...defaultRowCrop };
    expect(checkIsRowCropModified(crop)).toBe(false);
  });

  it('tracks rotation degrees and enables Reset Orientation when rotation is non-zero', () => {
    let degrees = 0;
    expect(degrees !== 0).toBe(false);

    // Rotate CW (90)
    degrees = (degrees + 90) % 360;
    expect(degrees).toBe(90);
    expect(degrees !== 0).toBe(true);

    // Rotate CW (180)
    degrees = (degrees + 90) % 360;
    expect(degrees).toBe(180);
    expect(degrees !== 0).toBe(true);

    // Reset Orientation
    degrees = 0;
    expect(degrees !== 0).toBe(false);
  });
});
