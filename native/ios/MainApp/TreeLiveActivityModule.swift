import ActivityKit
import Foundation

@objc(TreeLiveActivityModule)
final class TreeLiveActivityModule: NSObject {
    private static let stateQueue = DispatchQueue(label: "com.asciichristmastree.liveactivity.state")

    private static var cachedFrames: [[String]] = []
    private static var cachedCompactLeading: [String] = []
    private static var cachedCompactTrailing: [String] = []
    private static var cachedMinimalSymbols: [String] = []
    private static var cachedBaseState: Any? // TreeActivityAttributes.ContentState on iOS 16.1+
    private static var currentFrameIndex: Int = 0
    private static var backgroundKeepAliveEnabled: Bool = false
    private static var lastKnownStateNote: String?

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
            let activities = Activity<TreeActivityAttributes>.activities
            let active = activities.first(where: {
                $0.activityState == .active || $0.activityState == .stale
            })
            var result: [String: Any] = [
                "isSupported": true,
                "areActivitiesEnabled": authInfo.areActivitiesEnabled,
                "isActive": active != nil,
                "activityId": active?.id ?? NSNull(),
                "backgroundGpsActive": BackgroundLocationKeeper.shared.isActive,
                "locationAuthStatus": BackgroundLocationKeeper.shared.authorizationStatusString
            ]
            if !authInfo.areActivitiesEnabled {
                result["reason"] = "Live Activities are disabled for ASCII Christmas Tree in iOS Settings."
            } else if let extWarning = Self.extensionIntegrityWarning() {
                result["reason"] = extWarning
            } else if active == nil, let note = Self.stateQueue.sync(execute: { Self.lastKnownStateNote }) {
                result["reason"] = note
            }
            resolve(result)
        } else {
            resolve([
                "isSupported": false,
                "areActivitiesEnabled": false,
                "isActive": false,
                "activityId": NSNull(),
                "backgroundGpsActive": false,
                "locationAuthStatus": "unsupported",
                "reason": "Live Activities require iOS 16.2 or later."
            ])
        }
    }

    @objc(requestBackgroundLocationPermission:rejecter:)
    func requestBackgroundLocationPermission(
        _ resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        BackgroundLocationKeeper.shared.requestPermission()
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
            resolve([
                "locationAuthStatus": BackgroundLocationKeeper.shared.authorizationStatusString
            ])
        }
    }

    @objc(setBackgroundKeepAlive:resolver:rejecter:)
    func setBackgroundKeepAlive(
        _ enabled: Bool,
        resolver resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        Self.stateQueue.sync {
            Self.backgroundKeepAliveEnabled = enabled
        }

        if #available(iOS 16.2, *) {
            let hasActive = Activity<TreeActivityAttributes>.activities.contains(where: {
                $0.activityState == .active || $0.activityState == .stale
            })
            if enabled && hasActive {
                Self.startBackgroundKeeperIfNeeded()
            } else if !enabled {
                BackgroundLocationKeeper.shared.stop()
            } else {
                BackgroundLocationKeeper.shared.requestPermission()
            }
        } else if !enabled {
            BackgroundLocationKeeper.shared.stop()
        }

        resolve([
            "enabled": enabled,
            "backgroundGpsActive": BackgroundLocationKeeper.shared.isActive,
            "locationAuthStatus": BackgroundLocationKeeper.shared.authorizationStatusString
        ])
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
        let keepAlive = (payload["backgroundGpsEnabled"] as? Bool) ?? false
        Self.cacheFrames(from: payload, baseState: state, keepAlive: keepAlive)
        let extWarning = Self.extensionIntegrityWarning()

        Task {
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

                Self.stateQueue.sync {
                    Self.lastKnownStateNote = nil
                }
                Self.observeActivityLifecycle(activity)

                if keepAlive {
                    Self.startBackgroundKeeperIfNeeded()
                } else {
                    BackgroundLocationKeeper.shared.stop()
                }

                var response: [String: Any] = [
                    "activityId": activity.id,
                    "backgroundGpsActive": keepAlive,
                    "locationAuthStatus": BackgroundLocationKeeper.shared.authorizationStatusString
                ]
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
        let keepAlive = (payload["backgroundGpsEnabled"] as? Bool)
            ?? Self.stateQueue.sync { Self.backgroundKeepAliveEnabled }
        Self.cacheFrames(from: payload, baseState: state, keepAlive: keepAlive)

        Task {
            guard let active = Activity<TreeActivityAttributes>.activities.first(where: {
                $0.activityState == .active || $0.activityState == .stale
            }) else {
                resolve(["updated": false, "activityId": NSNull()])
                return
            }

            let content = ActivityContent(state: state, staleDate: nil)
            await active.update(content)

            if keepAlive {
                Self.startBackgroundKeeperIfNeeded()
            } else {
                BackgroundLocationKeeper.shared.stop()
            }

            resolve(["updated": true, "activityId": active.id])
        }
    }

    @objc(endActivity:rejecter:)
    func endActivity(
        _ resolve: @escaping RCTPromiseResolveBlock,
        rejecter reject: @escaping RCTPromiseRejectBlock
    ) {
        BackgroundLocationKeeper.shared.stop()

        guard #available(iOS 16.2, *) else {
            resolve(["ended": false])
            return
        }

        Self.stateQueue.sync {
            Self.lastKnownStateNote = nil
        }

        Task {
            let activities = Activity<TreeActivityAttributes>.activities
            for activity in activities {
                await activity.end(nil, dismissalPolicy: .immediate)
            }
            resolve(["ended": !activities.isEmpty])
        }
    }

    @available(iOS 16.2, *)
    private static func observeActivityLifecycle(_ activity: Activity<TreeActivityAttributes>) {
        Task.detached(priority: .utility) {
            for await newState in activity.activityStateUpdates {
                switch newState {
                case .active:
                    break
                case .stale:
                    stateQueue.sync {
                        lastKnownStateNote = "Live Activity became stale; tap Restart to refresh."
                    }
                case .dismissed:
                    stateQueue.sync {
                        lastKnownStateNote = "Live Activity was dismissed by iOS or swiped away."
                    }
                    BackgroundLocationKeeper.shared.stop()
                case .ended:
                    stateQueue.sync {
                        lastKnownStateNote = nil
                    }
                    BackgroundLocationKeeper.shared.stop()
                @unknown default:
                    break
                }
            }
        }
    }

    @available(iOS 16.2, *)
    private static func startBackgroundKeeperIfNeeded() {
        BackgroundLocationKeeper.shared.start(intervalSeconds: 15.0) {
            Self.advanceBackgroundTwinkleFrame()
        }
    }

    @available(iOS 16.2, *)
    private static func advanceBackgroundTwinkleFrame() {
        let snapshot: (TreeActivityAttributes.ContentState, Int)? = stateQueue.sync {
            guard let base = cachedBaseState as? TreeActivityAttributes.ContentState,
                  base.twinklingEnabled,
                  !cachedFrames.isEmpty else {
                return nil
            }
            let nextIdx = (currentFrameIndex + 1) % cachedFrames.count
            currentFrameIndex = nextIdx

            var next = base
            next.treeLines = cachedFrames[nextIdx]
            if nextIdx < cachedCompactLeading.count {
                next.compactLeading = cachedCompactLeading[nextIdx]
            }
            if nextIdx < cachedCompactTrailing.count {
                next.compactTrailing = cachedCompactTrailing[nextIdx]
            }
            if nextIdx < cachedMinimalSymbols.count {
                next.minimalSymbol = cachedMinimalSymbols[nextIdx]
            }
            next.frameIndex = nextIdx
            cachedBaseState = next
            return (next, nextIdx)
        }

        guard let (nextState, _) = snapshot else { return }

        Task.detached(priority: .utility) {
            guard let active = Activity<TreeActivityAttributes>.activities.first(where: {
                $0.activityState == .active || $0.activityState == .stale
            }) else {
                BackgroundLocationKeeper.shared.stop()
                return
            }
            let content = ActivityContent(state: nextState, staleDate: nil)
            await active.update(content)
        }
    }

    @available(iOS 16.1, *)
    private static func cacheFrames(
        from payload: NSDictionary,
        baseState: TreeActivityAttributes.ContentState,
        keepAlive: Bool
    ) {
        stateQueue.sync {
            cachedBaseState = baseState
            currentFrameIndex = baseState.frameIndex
            backgroundKeepAliveEnabled = keepAlive

            if let frames = payload["allFrames"] as? [[String]], !frames.isEmpty {
                cachedFrames = frames
            } else {
                cachedFrames = [baseState.treeLines]
            }
            cachedCompactLeading = (payload["allCompactLeading"] as? [String]) ?? [baseState.compactLeading]
            cachedCompactTrailing = (payload["allCompactTrailing"] as? [String]) ?? [baseState.compactTrailing]
            cachedMinimalSymbols = (payload["allMinimalSymbols"] as? [String]) ?? [baseState.minimalSymbol]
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
