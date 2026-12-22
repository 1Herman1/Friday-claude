interface RowSlot { left: number; top: number; width: number }
export interface RowTransform { x: number; scale: number }

export function rowTransforms(slots: readonly RowSlot[], grid: { left: number; width: number }, gap: number, active: number | null): RowTransform[] {
  const result = slots.map(() => ({ x: 0, scale: 1 }))
  if (active === null || !slots[active]) return result
  const row = slots.map((slot, index) => ({ slot, index })).filter(({ slot }) => Math.abs(slot.top - slots[active].top) < 1)
  const scales = row.map(({ index }) => index === active ? 1.05 : .95)
  const width = row.reduce((sum, { slot }, index) => sum + slot.width * scales[index], gap * (row.length - 1))
  let left = grid.left + (grid.width - width) / 2
  row.forEach(({ slot, index }, position) => {
    const scale = scales[position]
    result[index] = { x: left + slot.width * scale / 2 - (slot.left + slot.width / 2), scale }
    left += slot.width * scale + gap
  })
  return result
}

export function interpolateRow(from: readonly RowTransform[], to: readonly RowTransform[], progress: number): RowTransform[] {
  return to.map((target, index) => ({
    x: from[index].x + (target.x - from[index].x) * progress,
    scale: from[index].scale + (target.scale - from[index].scale) * progress,
  }))
}
