// SPDX-License-Identifier: GPL-3.0-only
// The app's bridge view controller (created by SceneDelegate; Main.storyboard names it too). It
// registers the app's own local plugins, which ship inside the app target rather than as npm packages.
import Capacitor
import UIKit

class MainViewController: CAPBridgeViewController {
    override open func capacitorDidLoad() {
        bridge?.registerPluginInstance(AppSettingsPlugin())
        // "Read from label" with Apple Vision (ADR-0009); iOS only, like AppSettings.
        bridge?.registerPluginInstance(LabelReaderPlugin())
        // Keeps the screen on in the shop (shopping list); like AppSettings, on both platforms.
        bridge?.registerPluginInstance(KeepAwakePlugin())
    }
}
