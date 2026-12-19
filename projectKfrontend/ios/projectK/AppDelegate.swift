import UIKit
import React
import React_RCTAppDelegate
import ReactAppDependencyProvider
import GoogleMaps

@main
class AppDelegate: UIResponder, UIApplicationDelegate {
  var window: UIWindow?

  var reactNativeDelegate: ReactNativeDelegate?
  var reactNativeFactory: RCTReactNativeFactory?

  func application(
    _ application: UIApplication,
    didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]? = nil
  ) -> Bool {
    if let mapsApiKey = resolveGoogleMapsApiKey() {
      GMSServices.provideAPIKey(mapsApiKey)
    } else {
#if DEBUG
      NSLog("Google Maps API key is not configured (missing GMSApiKey / GOOGLE_MAPS_IOS_API_KEY).")
#endif
    }

    let delegate = ReactNativeDelegate()
    let factory = RCTReactNativeFactory(delegate: delegate)
    delegate.dependencyProvider = RCTAppDependencyProvider()

    reactNativeDelegate = delegate
    reactNativeFactory = factory

    window = UIWindow(frame: UIScreen.main.bounds)

    factory.startReactNative(
      withModuleName: "projectK",
      in: window,
      launchOptions: launchOptions
    )

    return true
  }

  func application(
    _ app: UIApplication,
    open url: URL,
    options: [UIApplication.OpenURLOptionsKey : Any] = [:]
  ) -> Bool {
    RCTLinkingManager.application(app, open: url, options: options)
  }

  func application(
    _ application: UIApplication,
    continue userActivity: NSUserActivity,
    restorationHandler: @escaping ([UIUserActivityRestoring]?) -> Void
  ) -> Bool {
    RCTLinkingManager.application(application, continue: userActivity, restorationHandler: restorationHandler)
  }

  private func resolveGoogleMapsApiKey() -> String? {
    if let plistValue = Bundle.main.object(forInfoDictionaryKey: "GMSApiKey") as? String {
      let normalized = normalizedGoogleMapsApiKey(plistValue)
      if !normalized.isEmpty {
        return normalized
      }
    }

    if let envValue = ProcessInfo.processInfo.environment["GOOGLE_MAPS_IOS_API_KEY"] {
      let normalized = normalizedGoogleMapsApiKey(envValue)
      if !normalized.isEmpty {
        return normalized
      }
    }

    return nil
  }

  private func normalizedGoogleMapsApiKey(_ value: String?) -> String {
    let trimmed = (value ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
    if trimmed.isEmpty {
      return ""
    }
    if trimmed.contains("$(") || trimmed.contains("GOOGLE_MAPS_IOS_API_KEY") {
      return ""
    }
    return trimmed
  }
}

class ReactNativeDelegate: RCTDefaultReactNativeFactoryDelegate {
  override func sourceURL(for bridge: RCTBridge) -> URL? {
    self.bundleURL()
  }

  override func bundleURL() -> URL? {
#if DEBUG
    RCTBundleURLProvider.sharedSettings().jsBundleURL(forBundleRoot: "index")
#else
    Bundle.main.url(forResource: "main", withExtension: "jsbundle")
#endif
  }
}
