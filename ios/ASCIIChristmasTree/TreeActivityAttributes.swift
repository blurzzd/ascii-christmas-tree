import ActivityKit
import Foundation

/// Shared ActivityAttributes compiled into both the main app target and
/// the ChristmasTreeWidgetExtension target so ActivityKit can serialize
/// ContentState updates cleanly across the XPC boundary.
@available(iOS 16.1, *)
public struct TreeActivityAttributes: ActivityAttributes {
    public struct ContentState: Codable, Hashable {
        public var treeLines: [String]
        public var compactLeading: String
        public var compactTrailing: String
        public var minimalSymbol: String
        public var subtitle: String
        public var frameIndex: Int
        public var twinklingEnabled: Bool
        public var snowfallEnabled: Bool
        public var foliageHex: String
        public var starHex: String
        public var ornamentPrimaryHex: String
        public var ornamentSecondaryHex: String
        public var trunkHex: String
        public var snowHex: String
        public var backgroundHex: String
        public var accentHex: String

        public init(
            treeLines: [String],
            compactLeading: String,
            compactTrailing: String,
            minimalSymbol: String,
            subtitle: String,
            frameIndex: Int,
            twinklingEnabled: Bool,
            snowfallEnabled: Bool,
            foliageHex: String,
            starHex: String,
            ornamentPrimaryHex: String,
            ornamentSecondaryHex: String,
            trunkHex: String,
            snowHex: String,
            backgroundHex: String,
            accentHex: String
        ) {
            self.treeLines = treeLines
            self.compactLeading = compactLeading
            self.compactTrailing = compactTrailing
            self.minimalSymbol = minimalSymbol
            self.subtitle = subtitle
            self.frameIndex = frameIndex
            self.twinklingEnabled = twinklingEnabled
            self.snowfallEnabled = snowfallEnabled
            self.foliageHex = foliageHex
            self.starHex = starHex
            self.ornamentPrimaryHex = ornamentPrimaryHex
            self.ornamentSecondaryHex = ornamentSecondaryHex
            self.trunkHex = trunkHex
            self.snowHex = snowHex
            self.backgroundHex = backgroundHex
            self.accentHex = accentHex
        }

        public static var preview: ContentState {
            ContentState(
                treeLines: [
                    "       ★       ",
                    "      /o\\      ",
                    "     /***\\     ",
                    "    /o****\\    ",
                    "   /**+***o\\   ",
                    "  /*o*****+*\\  ",
                    "      |||      "
                ],
                compactLeading: "/★\\",
                compactTrailing: "★·",
                minimalSymbol: "★",
                subtitle: "Merry & Bright",
                frameIndex: 0,
                twinklingEnabled: true,
                snowfallEnabled: true,
                foliageHex: "#34D399",
                starHex: "#FCD34D",
                ornamentPrimaryHex: "#F87171",
                ornamentSecondaryHex: "#60A5FA",
                trunkHex: "#B47447",
                snowHex: "#E0F2FE",
                backgroundHex: "#07110C",
                accentHex: "#10B981"
            )
        }
    }

    public var treeId: String
    public var designName: String

    public init(treeId: String, designName: String) {
        self.treeId = treeId
        self.designName = designName
    }
}
