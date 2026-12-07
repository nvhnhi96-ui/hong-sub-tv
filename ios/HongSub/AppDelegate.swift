import UIKit
import AVFoundation

/// Hóng Sub for iPhone and iPad: the very same Hóng Sub page as the Windows and Android apps, in a WKWebView.
/// The app adds what a page cannot do: PS5 / PS4 Remote Play (the core in rp/mobile, built on chiaki-ng,
/// AGPL-3.0, which also serves the page on 127.0.0.1) and the PlayStation Network sign-in.
@main
final class AppDelegate: UIResponder, UIApplicationDelegate {
    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        /* the Vietnamese voice plays even with the silent switch on, mixed with other sound */
        try? AVAudioSession.sharedInstance().setCategory(.playback, mode: .spokenAudio, options: [.mixWithOthers])
        try? AVAudioSession.sharedInstance().setActive(true)
        return true
    }

    /* the person closed Hóng Sub from the app switcher (iOS says so only while the app is still awake): noted, so the
       next start within a few minutes is not counted as "app bị tắt ngang" (MainViewController.closedAt) */
    func applicationWillTerminate(_ application: UIApplication) {
        UserDefaults.standard.set(Date().timeIntervalSince1970, forKey: "hsClosedAt")
    }

    /* the window is opened by SceneDelegate (required by iOS 27 for apps built with its SDK, see there); said here in
       code as well as in Info.plist (UIApplicationSceneManifest), so a slip in one of the two cannot stop the app */
    func application(_ application: UIApplication, configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let c = UISceneConfiguration(name: "Default Configuration", sessionRole: connectingSceneSession.role)
        c.delegateClass = SceneDelegate.self
        return c
    }
}
