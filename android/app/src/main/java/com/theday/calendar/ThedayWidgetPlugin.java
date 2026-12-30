package com.theday.calendar;

import android.content.Context;
import android.content.SharedPreferences;

import com.getcapacitor.JSObject;
import com.getcapacitor.Plugin;
import com.getcapacitor.PluginCall;
import com.getcapacitor.PluginMethod;
import com.getcapacitor.annotation.CapacitorPlugin;

@CapacitorPlugin(name = "ThedayWidget")
public class ThedayWidgetPlugin extends Plugin {

    @PluginMethod
    public void syncWidget(PluginCall call) {
        Context context = getContext();
        SharedPreferences prefs = context.getSharedPreferences(ThedayWidgetHelper.PREFS_NAME, Context.MODE_PRIVATE);
        SharedPreferences.Editor ed = prefs.edit();
        ed.putString("theme", call.getString("theme", "ivory"));
        ed.putString("realCurrentDate", call.getString("realCurrentDate", ""));
        ed.putString("pinnedTitle", call.getString("pinnedTitle", ""));
        ed.putString("pinnedDate", call.getString("pinnedDate", ""));
        ed.putString("pinnedKind", call.getString("pinnedKind", "countdown"));
        ed.putBoolean("pinnedRepeatYearly", call.getBoolean("pinnedRepeatYearly", false));
        ed.putString("quote", call.getString("quote", "「凡是过去，皆为序章。」— 莎士比亚"));
        ed.apply();

        ThedayWidget2x2.updateAll(context);
        ThedayWidget4x2.updateAll(context);

        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }
}
