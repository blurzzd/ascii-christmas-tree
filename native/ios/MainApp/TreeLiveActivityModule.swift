import ActivityKit
import Foundation

@objc(TreeLiveActivityModule)
final class TreeLiveActivityModule: NSObject {
    @objc
    static func requiresMainQueueSetup() -> Bool {
        return false
    }

    @objc(getStatus:rejecter:)
    func getStatus(
        _ resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        if #available(iOS 16.2, *) {
            let authInfo = ActivityAuthorizationInfo()
            let active = Activity<TreeActivityAttributes>.activities.first
            var result: [String: Any] = [
                "isSupported": true,
                "areActivitiesEnabled": authInfo.areActivitiesEnabled,
                "isActive": active != nil,
                "activityId": active?.id ?? NSNull()
            ]
            if !authInfo.areActivitiesEnabled {
                result["reason"] = "Live Activities are disabled for ASCII Christmas Tree in iOS Settings."
            } else if let extWarning = Self.extensionIntegrityWarning() {
                result["reason"] = extWarning
            }
            resolve(result)
        } else {
            resolve([
                "isSupported": false,
                "areActivitiesEnabled": false,
                "isActive": false,
                "activityId": NSNull(),
                "reason": "Live Activities require iOS 16.2 or later."
            ])
        }
    }

    @objc(startActivity:resolver:rejecter:)
    func startActivity(
        _ payload: NSDictionary,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        guard #available(iOS 16.2, *) else {
            reject("UNSUPPORTED_IOS", "Live Activities require iOS 16.2 or later.", nil)
            return
        }

        let authInfo = ActivityAuthorizationInfo()
        guard authInfo.areActivitiesEnabled else {
            reject(
                "LIVE_ACTIVITIES_DISABLED",
                "Live Activities are disabled. Enable them in iOS Settings -> ASCII Christmas Tree.",
                nil
            )
            return
        }

        let designName = (payload["designName"] as? String) ?? "Classic Pine"
        let state = Self.makeContentState(from: payload)
        let extWarning = Self.extensionIntegrityWarning()

        Task {
            // End any existing ASCII tree Live Activity before creating a fresh one
            for existing in Activity<TreeActivityAttributes>.activities {
                await existing.end(nil, dismissalPolicy: .immediate)
            }

            let attributes = TreeActivityAttributes(
                treeId: UUID().uuidString,
                designName: designName
            )
            let content = ActivityContent(state: state, staleDate: nil)

            do {
                let activity = try Activity<TreeActivityAttributes>.request(
                    attributes: attributes,
                    content: content,
                    pushType: nil
                )
                var response: [String: Any] = ["activityId": activity.id]
                if let warning = extWarning {
                    response["warning"] = warning
                }
                resolve(response)
            } catch {
                let diag = Self.runtimeDiagnostics()
                reject(
                    "ACTIVITY_START_FAILED",
                    "Could not start Live Activity: \(error.localizedDescription) [\(diag)]",
                    error
                )
            }
        }
    }

    @objc(updateActivity:resolver:rejecter:)
    func updateActivity(
        _ payload: NSDictionary,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        guard #available(iOS 16.2, *) else {
            resolve(["updated": false, "activityId": NSNull()])
            return
        }

        let state = Self.makeContentState(from: payload)

        Task {
            guard let active = Activity<TreeActivityAttributes>.activities.first else {
                resolve(["updated": false, "activityId": NSNull()])
                return
            }

            let content = ActivityContent(state: state, staleDate: nil)
            await active.update(content)
            resolve(["updated": true, "activityId": active.id])
        }
    }

    @objc(endActivity:rejecter:)
    func endActivity(
        _ resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        guard #available(iOS 16.2, *) else {
            resolve(["ended": false])
            return
        }

        Task {
            let activities = Activity<TreeActivityAttributes>.activities
            for activity in activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            resolve(["ended": !activities.isEmpty])
        }
    }

    @available(iOS 16.1, *)
    private static func makeContentState(
        from payload: NSDictionary
    ) -> TreeActivityAttributes.ContentState {
        let fallback = TreeActivityAttributes.ContentState.preview
        return TreeActivityAttributes.ContentState(
            treeLines: (payload["treeLines"] as? [String]) ?? fallback.treeLines,
            compactLeading: (payload["compactLeading"] as? String) ?? fallback.compactLeading,
            compactTrailing: (payload["compactTrailing"] as? String) ?? fallback.compactTrailing,
            minimalSymbol: (payload["minimalSymbol"] as? String) ?? fallback.minimalSymbol,
            subtitle: (payload["subtitle"] as? String) ?? fallback.subtitle,
            frameIndex: (payload["frameIndex"] as? Int) ?? 0,
            twinklingEnabled: (payload["twinklingEnabled"] as? Bool) ?? true,
            snowfallEnabled: (payload["snowfallEnabled"] as? Bool) ?? true,
            foliageHex: (payload["foliageHex"] as? String) ?? fallback.foliageHex,
            starHex: (payload["starHex"] as? String) ?? fallback.starHex,
            ornamentPrimaryHex: (payload["ornamentPrimaryHex"] as? String) ?? fallback.ornamentPrimaryHex,
            ornamentSecondaryHex: (payload["ornamentSecondaryHex"] as? String) ?? fallback.ornamentSecondaryHex,
            trunkHex: (payload["trunkHex"] as? String) ?? fallback.trunkHex,
            snowHex: (payload["snowHex"] as? String) ?? fallback.snowHex,
            backgroundHex: (payload["backgroundHex"] as? String) ?? fallback.backgroundHex,
            accentHex: (payload["accentHex"] as? String) ?? fallback.accentHex
        )
    }

    /// Detects the two most common sideloading issues that cause Activity.request()
    /// to succeed silently without displaying anything on the Dynamic Island / Lock Screen:
    /// 1. The installer removed PlugIns/ChristmasTreeWidgetExtension.appex.
    /// 2. The installer changed the main app's bundle ID without matching the extension's bundle ID prefix.
    private static func extensionIntegrityWarning() -> String? {
        let mainBundleId = Bundle.main.bundleIdentifier ?? ""
        guard let plugInsURL = Bundle.main.builtInPlugInsURL,
              let items = try? FileManager.default.contentsOfDirectory(atPath: plugInsURL.path),
              let appexName = items.first(where: { $0.hasSuffix(".appex") }) else {
            return "Widget Extension (.appex) was removed during installation. Re-install with App Extensions enabled so the Dynamic Island UI can render."
        }

        let appexURL = plugInsURL.appendingPathComponent(appexName)
        if let extBundle = Bundle(url: appexURL),
           let extId = extBundle.bundleIdentifier,
           !mainBundleId.isEmpty,
           !extId.hasPrefix(mainBundleId + ".") {
            return "Widget Extension bundle ID (\(extId)) does not match host app (\(mainBundleId)). Re-sign both with matching bundle ID prefix."
        }

        return nil
    }

    private static func runtimeDiagnostics() -> String {
        let bundleId = Bundle.main.bundleIdentifier ?? "nil"
        let plistFlag = Bundle.main.object(forInfoDictionaryKey: "NSSupportsLiveActivities")
        let plistDesc = plistFlag.map { String(describing: $0) } ?? "MISSING"
        var appexDesc = "none"
        if let plugInsURL = Bundle.main.builtInPlugInsURL,
           let items = try? FileManager.default.contentsOfDirectory(atPath: plugInsURL.path),
           let appexName = items.first(where: { $0.hasSuffix(".appex") }) {
            let extId = Bundle(url: plugInsURL.appendingPathComponent(appexName))?.bundleIdentifier ?? "unknown"
            appexDesc = "\(appexName)(\(extId))"
        }
        return "bundle=\(bundleId), plistKey=\(plistDesc), appex=\(appexDesc)"
    }
}
