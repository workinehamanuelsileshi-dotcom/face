import { SpatialSelectionInfo } from '../types';

/**
 * Tracks active hovered, primary selected, and secondary comparison 3D scene objects.
 */
export class ObjectSelectionManager {
  private hovered: SpatialSelectionInfo | null = null;
  private selected: SpatialSelectionInfo | null = null;
  private compareTarget: SpatialSelectionInfo | null = null;

  setHovered(info: SpatialSelectionInfo | null): void {
    this.hovered = info;
  }

  getHovered(): SpatialSelectionInfo | null {
    return this.hovered;
  }

  select(info: SpatialSelectionInfo | null): SpatialSelectionInfo | null {
    this.selected = info;
    if (info && this.compareTarget?.id === info.id) {
      this.compareTarget = null;
    }
    return this.selected;
  }

  setComparePair(
    primary: SpatialSelectionInfo | null,
    secondary: SpatialSelectionInfo | null
  ): void {
    this.selected = primary;
    this.compareTarget = secondary;
  }

  getSelected(): SpatialSelectionInfo | null {
    return this.selected;
  }

  getCompareTarget(): SpatialSelectionInfo | null {
    return this.compareTarget;
  }

  clear(): void {
    this.hovered = null;
    this.selected = null;
    this.compareTarget = null;
  }
}
