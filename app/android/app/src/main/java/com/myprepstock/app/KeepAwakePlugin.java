// SPDX-License-Identifier: GPL-3.0-only
package com.myprepstock.app;

import android.app.Activity;
import android.view.WindowManager;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

/**
 * Local plugin "KeepAwake": keeps the screen on while the shopping list is "in the shop"
 * (PlatformService.keepAwake, docs/design/shopping-list.md SL 7) with FLAG_KEEP_SCREEN_ON on the
 * activity window. No permission, no Play Services, no network, no data.
 */
@CapacitorPlugin(name = "KeepAwake")
public class KeepAwakePlugin extends Plugin {

    @PluginMethod
    public void keepAwake(PluginCall call) {
        setFlag(call, true);
    }

    @PluginMethod
    public void allowSleep(PluginCall call) {
        setFlag(call, false);
    }

    private void setFlag(PluginCall call, boolean on) {
        Activity activity = getActivity();
        if (activity == null) {
            call.reject("No activity");
            return;
        }
        activity.runOnUiThread(() -> {
            if (on) {
                activity.getWindow().addFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            } else {
                activity.getWindow().clearFlags(WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON);
            }
            call.resolve();
        });
    }
}
