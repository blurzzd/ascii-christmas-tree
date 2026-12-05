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

// MARK: - Lightweight Monospaced AttributedString ASCII Tree Renderer

/// Renders the entire ASCII Christmas tree as a single SwiftUI Text(AttributedString).
/// Uses leading alignment + non-breaking spaces (U+00A0) so CoreText never strips
/// trailing whitespace and every branch, ornament, and trunk stays locked to a rigid
/// monospaced grid regardless of asymmetric snowfall characters.
@available(iOS 16.2, *)
private struct ASCIITreeCanvas: View {
    let state: TreeActivityAttributes.ContentState
    let fontSize: CGFloat
    var lineSpacing: CGFloat = 1

    private static let starSet: Set<Character> = ["★", "✶", "✦"]
    private static let primaryOrnamentSet: Set<Character> = ["o", "O", "@", "◉", "✧"]
    private static let secondaryOrnamentSet: Set<Character> = ["+", "°", "~"]
    private static let trunkSet: Set<Character> = ["|", "="]
    private static let snowSet: Set<Character> = ["·", "˙", "❄", "˚", ",", "."]

    var body: some View {
        Text(buildAttributedTree())
            .font(.system(size: fontSize, weight: .semibold, design: .monospaced))
            .multilineTextAlignment(.leading)
            .lineSpacing(lineSpacing)
            .fixedSize(horizontal: true, vertical: true)
    }

    private func buildAttributedTree() -> AttributedString {
        let foliageColor = Color(hex: state.foliageHex)
        let starColor = Color(hex: state.starHex)
        let ornamentPrimary = Color(hex: state.ornamentPrimaryHex)
        let ornamentSecondary = Color(hex: state.ornamentSecondaryHex)
        let trunkColor = Color(hex: state.trunkHex)
        let snowColor = Color(hex: state.snowHex).opacity(0.9)
        let totalRows = state.treeLines.count
        let maxCols = state.treeLines.map { $0.count }.max() ?? 0

        var output = AttributedString()

        for (rowIndex, rawLine) in state.treeLines.enumerated() {
            // Normalize every row to identical width and preserve spaces with U+00A0
            let paddedLine: String
            if rawLine.count < maxCols {
                paddedLine = rawLine + String(repeating: " ", count: maxCols - rawLine.count)
            } else {
                paddedLine = rawLine
            }

            let lineLen = paddedLine.count
            var currentRun = ""
            var currentColor: Color?

            func flushRun() {
                guard !currentRun.isEmpty else { return }
                var segment = AttributedString(currentRun)
                if let col = currentColor {
                    segment.foregroundColor = col
                }
                output.append(segment)
                currentRun = ""
            }

            for (colIndex, ch) in paddedLine.enumerated() {
                let renderChar: Character = (ch == " ") ? "\u{00A0}" : ch
                let color = colorForCharacter(
                    ch,
                    rowIndex: rowIndex,
                    colIndex: colIndex,
                    totalRows: totalRows,
                    lineLength: lineLen,
                    snowfallEnabled: state.snowfallEnabled,
                    foliageColor: foliageColor,
                    starColor: starColor,
                    ornamentPrimary: ornamentPrimary,
                    ornamentSecondary: ornamentSecondary,
                    trunkColor: trunkColor,
                    snowColor: snowColor
                )

                if currentColor == color {
                    currentRun.append(renderChar)
                } else {
                    flushRun()
                    currentColor = color
                    currentRun = String(renderChar)
                }
            }
            flushRun()

            if rowIndex < totalRows - 1 {
                output.append(AttributedString("\n"))
            }
        }

        return output
    }

    private func colorForCharacter(
        _ ch: Character,
        rowIndex: Int,
        colIndex: Int,
        totalRows: Int,
        lineLength: Int,
        snowfallEnabled: Bool,
        foliageColor: Color,
        starColor: Color,
        ornamentPrimary: Color,
        ornamentSecondary: Color,
        trunkColor: Color,
        snowColor: Color
    ) -> Color {
        if ch == " " {
            return foliageColor
        }
        // Any non-space glyph in the outer 2 snowfall margin columns is a snowflake
        if snowfallEnabled && (colIndex < 2 || colIndex >= lineLength - 2) {
            return snowColor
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
            return snowColor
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
        Text(buildMiniGlyph())
            .font(.system(size: 7, weight: .bold, design: .monospaced))
            .multilineTextAlignment(.center)
            .lineSpacing(-2)
    }

    private func buildMiniGlyph() -> AttributedString {
        var top = AttributedString("\(state.minimalSymbol)\n")
        top.foregroundColor = Color(hex: state.starHex)

        var left = AttributedString("/")
        left.foregroundColor = Color(hex: state.foliageHex)

        var mid = AttributedString("o")
        mid.foregroundColor = Color(hex: state.ornamentPrimaryHex)

        var right = AttributedString("\\")
        right.foregroundColor = Color(hex: state.foliageHex)

        top.append(left)
        top.append(mid)
        top.append(right)
        return top
    }
}

// MARK: - Lock Screen / Notification Banner View

@available(iOS 16.2, *)
private struct LockScreenTreeView: View {
    let context: ActivityViewContext<TreeActivityAttributes>

    var body: some View {
        let state = context.state
        let accentColor = Color(hex: state.accentHex)
        let starColor = Color(hex: state.starHex)
        let snowColor = Color(hex: state.snowHex)

        HStack(spacing: 14) {
            ASCIITreeCanvas(state: state, fontSize: 11, lineSpacing: 1)
                .padding(.vertical, 2)

            VStack(alignment: .leading, spacing: 4) {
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
                    VStack(spacing: 2) {
                        ASCIITreeCanvas(state: state, fontSize: 9.5, lineSpacing: 0)
                        Text("· \(state.subtitle) ·")
                            .font(.system(size: 9.5, weight: .medium, design: .monospaced))
                            .foregroundColor(snowColor.opacity(0.9))
                            .lineLimit(1)
                    }
                    .frame(maxWidth: .infinity)
                    .padding(.bottom, 1)
                }
            } compactLeading: {
                MiniTreeGlyph(state: state)
                    .padding(.leading, 2)
            } compactTrailing: {
                Text(state.compactTrailing)
                    .font(.system(size: 12, weight: .bold, design: .monospaced))
                    .foregroundColor(starColor)
                    .padding(.trailing, 2)
            } minimal: {
                MiniTreeGlyph(state: state)
            }
            .widgetURL(URL(string: "com.asciichristmastree.app://open"))
            .keylineTint(accentColor)
        }
    }
}
