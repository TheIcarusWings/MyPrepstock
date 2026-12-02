// SPDX-License-Identifier: GPL-3.0-only
package com.myprepstock.app;

import android.os.Bundle;
import androidx.core.content.ContextCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {

    @Override
    public void onCreate(Bundle savedInstanceState) {
        // The app's own local plugins are registered before the bridge starts.
        registerPlugin(AppSettingsPlugin.class);
        // Keeps the screen on in the shop (shopping list, FLAG_KEEP_SCREEN_ON).
        registerPlugin(KeepAwakePlugin.class);
        super.onCreate(savedInstanceState);
        // The WebView is white until the app's first paint; give it the app background (light or
        // night, res/values*/colors.xml) so the splash hands off without a white flash (T20).
        if (getBridge() != null && getBridge().getWebView() != null) {
            getBridge().getWebView().setBackgroundColor(ContextCompat.getColor(this, R.color.mp_launch_bg));
        }
    }
}
