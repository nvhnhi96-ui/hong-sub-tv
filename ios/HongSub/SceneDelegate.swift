import UIKit

/// The app's one window, opened the way iOS 27 requires (the "scene" life cycle).
/// 7/12/2026: from build 1109 the app is built with Xcode 27 / the iOS 27 SDK. An app built with that SDK that still
/// opens its window from the app delegate is stopped by iOS 27 at launch, 0.15 s after opening (Apple TN3187;
/// TestFlight crash logs of build 1115 on iOS 27.2.1 and 27.3: EXC_BREAKPOINT in
/// _UIApplicationEvaluateRuntimeIssueForNoSceneLifecycleAdoption). The compile-only check in CI could not see it:
/// the app is now also started in a simulator there (.github/workflows/build.yml, job ios).
final class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let ws = scene as? UIWindowScene else { return }
        let w = UIWindow(windowScene: ws)
        w.rootViewController = MainViewController()
        w.makeKeyAndVisible()
        window = w
    }
}
