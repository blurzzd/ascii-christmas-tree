import CoreLocation
import Foundation

/// Optional low-power CoreLocation background keep-alive helper.
/// When explicitly enabled by the user, listens to coarse location updates so iOS
/// keeps the app process alive in the background and native Swift can advance
/// Live Activity twinkling frames on a restrained cadence.
final class BackgroundLocationKeeper: NSObject, CLLocationManagerDelegate {
    static let shared = BackgroundLocationKeeper()

    private let manager = CLLocationManager()
    private var isRunning = false
    private var onHeartbeat: (() -> Void)?
    private var heartbeatTimer: DispatchSourceTimer?

    private override init() {
        super.init()
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.manager.delegate = self
            self.manager.desiredAccuracy = kCLLocationAccuracyThreeKilometers
            self.manager.distanceFilter = kCLDistanceFilterNone
            self.manager.pausesLocationUpdatesAutomatically = false
        }
    }

    var authorizationStatusString: String {
        switch manager.authorizationStatus {
        case .authorizedAlways:
            return "authorizedAlways"
        case .authorizedWhenInUse:
            return "authorizedWhenInUse"
        case .denied:
            return "denied"
        case .restricted:
            return "restricted"
        case .notDetermined:
            return "notDetermined"
        @unknown default:
            return "unknown"
        }
    }

    var isActive: Bool {
        return isRunning
    }

    func requestPermission() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            switch self.manager.authorizationStatus {
            case .notDetermined:
                self.manager.requestAlwaysAuthorization()
            case .authorizedWhenInUse:
                self.manager.requestAlwaysAuthorization()
            default:
                break
            }
        }
    }

    func start(intervalSeconds: TimeInterval = 15.0, onHeartbeat: @escaping () -> Void) {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.onHeartbeat = onHeartbeat

            let status = self.manager.authorizationStatus
            if status == .notDetermined {
                self.manager.requestAlwaysAuthorization()
            } else if status == .authorizedWhenInUse {
                self.manager.requestAlwaysAuthorization()
            }

            if Self.hasLocationBackgroundMode() {
                self.manager.allowsBackgroundLocationUpdates = true
                self.manager.showsBackgroundLocationIndicator = (status != .authorizedAlways)
            }
            self.manager.pausesLocationUpdatesAutomatically = false
            self.manager.startUpdatingLocation()
            self.isRunning = true

            self.heartbeatTimer?.cancel()
            let timer = DispatchSource.makeTimerSource(queue: DispatchQueue.global(qos: .utility))
            timer.schedule(
                deadline: .now() + intervalSeconds,
                repeating: intervalSeconds,
                leeway: .seconds(2)
            )
            timer.setEventHandler { [weak self] in
                self?.onHeartbeat?()
            }
            timer.resume()
            self.heartbeatTimer = timer
        }
    }

    func stop() {
        DispatchQueue.main.async { [weak self] in
            guard let self = self else { return }
            self.heartbeatTimer?.cancel()
            self.heartbeatTimer = nil
            self.onHeartbeat = nil
            self.manager.stopUpdatingLocation()
            self.manager.allowsBackgroundLocationUpdates = false
            self.isRunning = false
        }
    }

    func locationManagerDidChangeAuthorization(_ manager: CLLocationManager) {
        let status = manager.authorizationStatus
        if isRunning && Self.hasLocationBackgroundMode() {
            manager.allowsBackgroundLocationUpdates = true
            manager.showsBackgroundLocationIndicator = (status != .authorizedAlways)
            if status == .authorizedAlways || status == .authorizedWhenInUse {
                manager.startUpdatingLocation()
            }
        }
    }

    func locationManager(_ manager: CLLocationManager, didUpdateLocations locations: [CLLocation]) {
        // Location updates simply keep the background execution budget alive;
        // actual Live Activity updates are strictly paced by heartbeatTimer.
    }

    func locationManager(_ manager: CLLocationManager, didFailWithError error: Error) {
        // Ignore transient GPS lookup errors; keep session active without crashing.
    }

    private static func hasLocationBackgroundMode() -> Bool {
        guard let modes = Bundle.main.object(forInfoDictionaryKey: "UIBackgroundModes") as? [String] else {
            return false
        }
        return modes.contains("location")
    }
}
