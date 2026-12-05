export type TreeDesignId =
  | 'classic'
  | 'layered'
  | 'nordic'
  | 'snowpine'
  | 'miniature';

export type AsciiStyleId = 'classic' | 'sparkle' | 'retro' | 'minimal';

export type ColorThemeId =
  | 'evergreen'
  | 'frost'
  | 'crimson'
  | 'gold'
  | 'aurora';

export interface TreeDesign {
  id: TreeDesignId;
  name: string;
  tagline: string;
  /**
   * Template rows using semantic tokens:
   *  S = topper star
   *  L = left edge (/), R = right edge (\)
   *  F = foliage fill
   *  A = primary ornament slot (twinkles)
   *  B = secondary ornament slot (twinkles alternately)
   *  G = garland accent
   *  T = trunk
   *  P = tree base / stand
   */
  template: string[];
}

export interface AsciiStyle {
  id: AsciiStyleId;
  name: string;
  description: string;
  stars: [string, string, string, string];
  foliage: string;
  leftEdge: string;
  rightEdge: string;
  garland: string;
  ornamentA: [string, string, string, string];
  ornamentB: [string, string, string, string];
  trunk: string;
  base: string;
  snowChars: [string, string, string];
  compactSymbols: [string, string, string, string];
}

export interface ColorTheme {
  id: ColorThemeId;
  name: string;
  description: string;
  backgroundHex: string;
  cardHex: string;
  foliageHex: string;
  starHex: string;
  ornamentPrimaryHex: string;
  ornamentSecondaryHex: string;
  trunkHex: string;
  snowHex: string;
  accentHex: string;
}

export interface TreePreferences {
  designId: TreeDesignId;
  styleId: AsciiStyleId;
  themeId: ColorThemeId;
  twinklingEnabled: boolean;
  snowfallEnabled: boolean;
  backgroundGpsEnabled: boolean;
  subtitle: string;
}

export interface RenderedTreeFrame {
  lines: string[];
  compactLeading: string;
  compactTrailing: string;
  minimalSymbol: string;
  frameIndex: number;
}

export interface LiveActivityPayload {
  designName: string;
  treeLines: string[];
  compactLeading: string;
  compactTrailing: string;
  minimalSymbol: string;
  allFrames: string[][];
  allCompactLeading: string[];
  allCompactTrailing: string[];
  allMinimalSymbols: string[];
  subtitle: string;
  frameIndex: number;
  twinklingEnabled: boolean;
  snowfallEnabled: boolean;
  backgroundGpsEnabled: boolean;
  foliageHex: string;
  starHex: string;
  ornamentPrimaryHex: string;
  ornamentSecondaryHex: string;
  trunkHex: string;
  snowHex: string;
  backgroundHex: string;
  accentHex: string;
}

export interface LiveActivityStatus {
  isSupported: boolean;
  areActivitiesEnabled: boolean;
  isActive: boolean;
  activityId: string | null;
  backgroundGpsActive?: boolean;
  locationAuthStatus?: string;
  reason?: string;
}
