import ActivityKit
import SwiftUI
import WidgetKit

// MARK: - Hex Color Utility

extension Color {
    init(hex: String) {
        let sanitized = hex
            .trimmingCharacters(in: CharacterSet.alphanumerics.inverted)
        var int: UInt64 = 0
        Scanner(string: sanitized).scanHexInt64(&int)

        let r, g, b: UInt64
        switch sanitized.count {
        case 6:
            (r, g, b) = ((int >> 16) & 0xFF, (int >> 8) & 0xFF, int & 0xFF)
        default:
            (r, g, b) = (52, 211, 153)
        }

        self.init(
            .sRGB,
            red: Double(r) / 255.0,
            green: Double(g) / 255.0,
            blue: Double(b) / 255.0,
            opacity: 1.0
        )
    }
}

// MARK: - Monospaced Colorized ASCII Tree Renderer

@available(iOS 16.2, *)
private struct ASCIITreeCanvas: View {
    let state: TreeActivityAttributes.ContentState
    let fontSize: CGFloat

    private static let starSet: Set<Character> = ["★", "✶", "✦"]
    private static let primaryOrnamentSet: Set<Character> = ["o", "O", "@", "◉", "✧"]
    private static let secondaryOrnamentSet: Set<Character> = ["+", "°", "~"]
    private static let trunkSet: Set<Character> = ["|", "="]
    private static let snowSet: Set<Character> = ["·", "˙", "❄", "˚", ",", "."]

    var body: some View {
        let foliageColor = Color(hex: state.foliageHex)
        let starColor = Color(hex: state.starHex)
        let ornamentPrimary = Color(hex: state.ornamentPrimaryHex)
        let ornamentSecondary = Color(hex: state.ornamentSecondaryHex)
        let trunkColor = Color(hex: state.trunkHex)
        let snowColor = Color(hex: state.snowHex)
        let totalRows = state.treeLines.count

        VStack(alignment: .center, spacing: 1) {
            ForEach(Array(state.treeLines.enumerated()), id: \.offset) { rowIndex, line in
                styledRow(
                    line: line,
                    rowIndex: rowIndex,
                    totalRows: totalRows,
                    foliageColor: foliageColor,
                    starColor: starColor,
                    ornamentPrimary: ornamentPrimary,
                    ornamentSecondary: ornamentSecondary,
                    trunkColor: trunkColor,
                    snowColor: snowColor
                )
                .font(.system(size: fontSize, weight: .semibold, design: .monospaced))
                .lineLimit(1)
                .minimumScaleFactor(0.7)
            }
        }
        .shadow(color: starColor.opacity(0.32), radius: 5, x: 0, y: 0)
    }

    private func styledRow(
        line: String,
        rowIndex: Int,
        totalRows: Int,
        foliageColor: Color,
        starColor: Color,
        ornamentPrimary: Color,
        ornamentSecondary: Color,
        trunkColor: Color,
        snowColor: Color
    ) -> Text {
        var combined = Text("")
        for (colIndex, ch) in line.enumerated() {
            let color = colorForCharacter(
                ch,
                rowIndex: rowIndex,
                colIndex: colIndex,
                totalRows: totalRows,
                foliageColor: foliageColor,
                starColor: starColor,
                ornamentPrimary: ornamentPrimary,
                ornamentSecondary: ornamentSecondary,
                trunkColor: trunkColor,
                snowColor: snowColor
            )
            combined = combined + Text(String(ch)).foregroundColor(color)
        }
        return combined
    }

    private func colorForCharacter(
        _ ch: Character,
        rowIndex: Int,
        colIndex: Int,
        totalRows: Int,
        foliageColor: Color,
        starColor: Color,
        ornamentPrimary: Color,
        ornamentSecondary: Color,
        trunkColor: Color,
        snowColor: Color
    ) -> Color {
        if ch == " " {
            return .clear
        }
        if rowIndex == 0 && (Self.starSet.contains(ch) || ch == "*" || ch == "+" || ch == "^") {
            return starColor
        }
        if rowIndex == totalRows - 1 && Self.trunkSet.contains(ch) {
            return trunkColor
        }
        if Self.starSet.contains(ch) {
            return starColor
        }
        if Self.primaryOrnamentSet.contains(ch) {
            return (rowIndex + colIndex) % 2 == 0 ? ornamentPrimary : ornamentSecondary
        }
        if Self.secondaryOrnamentSet.contains(ch) {
            return ornamentSecondary
        }
        if Self.snowSet.contains(ch) {
            return snowColor.opacity(0.88)
        }
        if Self.trunkSet.contains(ch) {
            return trunkColor
        }
        return foliageColor
    }
}

// MARK: - Miniature Tree Badge for Compact & Minimal Presentations

@available(iOS 16.2, *)
private struct MiniTreeGlyph: View {
    let state: TreeActivityAttributes.ContentState

    var body: some View {
        let starColor = Color(hex: state.starHex)
        let foliageColor = Color(hex: state.foliageHex)
        let ornamentColor = Color(hex: state.ornamentPrimaryHex)

        VStack(spacing: -2) {
            Text(state.minimalSymbol)
                .font(.system(size: 7, weight: .bold, design: .monospaced))
                .foregroundColor(starColor)
                .shadow(color: starColor.opacity(0.85), radius: 2)
            (
                Text("/").foregroundColor(foliageColor)
                + Text("o").foregroundColor(ornamentColor)
                + Text("\\").foregroundColor(foliageColor)
            )
            .font(.system(size: 7, weight: .bold, design: .monospaced))
        }
    }
}

// MARK: - Lock Screen / Notification Banner View

@available(iOS 16.2, *)
private struct LockScreenTreeView: View {
    let context: ActivityViewContext<TreeActivityAttributes>

    var body: some View {
        let state = context.state
        let bgColor = Color(hex: state.backgroundHex)
        let accentColor = Color(hex: state.accentHex)
        let starColor = Color(hex: state.starHex)
        let snowColor = Color(hex: state.snowHex)

        HStack(spacing: 14) {
            ASCIITreeCanvas(state: state, fontSize: 11)
                .frame(minWidth: 112)
                .padding(.vertical, 4)

            VStack(alignment: .leading, spacing: 5) {
                HStack(spacing: 5) {
                    Text(state.minimalSymbol)
                        .foregroundColor(starColor)
                    Text(context.attributes.designName)
                        .font(.system(size: 14, weight: .bold, design: .rounded))
                        .foregroundColor(.white)
                        .lineLimit(1)
                }

                Text(state.subtitle)
                    .font(.system(size: 12, weight: .medium, design: .rounded))
                    .foregroundColor(snowColor.opacity(0.9))
                    .lineLimit(1)

                HStack(spacing: 8) {
                    Text(state.twinklingEnabled ? "✦ Twinkle" : "• Static")
                        .font(.system(size: 10, weight: .semibold, design: .monospaced))
                        .foregroundColor(starColor)
                    if state.snowfallEnabled {
                        Text("❄ Snow")
                            .font(.system(size: 10, weight: .semibold, design: .monospaced))
                            .foregroundColor(snowColor)
                    }
                }
                .padding(.top, 2)

                Text("~ · ✦ · ~ · ✦ · ~")
                    .font(.system(size: 9, weight: .regular, design: .monospaced))
                    .foregroundColor(accentColor.opacity(0.75))
                    .lineLimit(1)
            }

            Spacer(minLength: 0)
        }
        .padding(.horizontal, 16)
        .padding(.vertical, 12)
        .background(
            LinearGradient(
                colors: [bgColor, Color.black.opacity(0.92)],
                startPoint: .topLeading,
                endPoint: .bottomTrailing
            )
        )
    }
}

// MARK: - Widget & Dynamic Island Configuration

@available(iOS 16.2, *)
public struct ChristmasTreeLiveActivity: Widget {
    public init() {}

    public var body: some WidgetConfiguration {
        ActivityConfiguration(for: TreeActivityAttributes.self) { context in
            LockScreenTreeView(context: context)
                .activityBackgroundTint(Color(hex: context.state.backgroundHex))
                .activitySystemActionForegroundColor(Color(hex: context.state.starHex))
        } dynamicIsland: { context in
            let state = context.state
            let starColor = Color(hex: state.starHex)
            let accentColor = Color(hex: state.accentHex)
            let snowColor = Color(hex: state.snowHex)

            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    HStack(spacing: 4) {
                        Text(state.minimalSymbol)
                            .font(.system(size: 12, weight: .bold, design: .monospaced))
                            .foregroundColor(starColor)
                        Text(context.attributes.designName)
                            .font(.system(size: 11, weight: .bold, design: .rounded))
                            .foregroundColor(.white)
                            .lineLimit(1)
                    }
                    .padding(.leading, 4)
                }

                DynamicIslandExpandedRegion(.trailing) {
                    Text(state.twinklingEnabled ? (state.snowfallEnabled ? "✦ ❄" : "✦") : "·")
                        .font(.system(size: 11, weight: .bold, design: .monospaced))
                        .foregroundColor(accentColor)
                        .padding(.horizontal, 8)
                        .padding(.vertical, 2)
                        .background(accentColor.opacity(0.16))
                        .clipShape(Capsule())
                        .padding(.trailing, 4)
                }

                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 4) {
                        ASCIITreeCanvas(state: state, fontSize: 11)
                        Text("· \(state.subtitle) ·")
                            .font(.system(size: 10, weight: .medium, design: .monospaced))
                            .foregroundColor(snowColor.opacity(0.9))
                            .lineLimit(1)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.bottom, 2)
                }
            } compactLeading: {
                MiniTreeGlyph(state: state)
                    .padding(.leading, 2)
            } compactTrailing: {
                Text(state.compactTrailing)
                    .font(.system(size: 12, weight: .bold, design: .monospaced))
                    .foregroundColor(starColor)
                    .shadow(color: starColor.opacity(0.7), radius: 3)
                    .padding(.trailing, 2)
            } minimal: {
                MiniTreeGlyph(state: state)
            }
            .widgetURL(URL(string: "com.asciichristmastree.app://open"))
            .keylineTint(accentColor)
        }
    }
}
