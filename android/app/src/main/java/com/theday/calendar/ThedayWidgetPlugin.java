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
        ed.putString("dateKey", call.getString("dateKey", ""));
        ed.putString("year", call.getString("year", ""));
        ed.putString("month", call.getString("month", ""));
        ed.putString("monthEn", call.getString("monthEn", ""));
        ed.putString("day", call.getString("day", ""));
        ed.putString("weekday", call.getString("weekday", ""));
        ed.putString("weekdayFull", call.getString("weekdayFull", ""));
        ed.putString("lunar", call.getString("lunar", ""));
        ed.putString("festival", call.getString("festival", ""));
        ed.putInt("pendingCount", call.getInt("pendingCount", 0));
        ed.putString("eventPrefix", call.getString("eventPrefix", "Theday"));
        ed.putString("eventNum", call.getString("eventNum", ""));
        ed.putString("eventUnit", call.getString("eventUnit", ""));
        ed.putString("eventShortTitle", call.getString("eventShortTitle", "Theday"));
        ed.putString("eventShortVal", call.getString("eventShortVal", "今日"));
        ed.putString("quote", call.getString("quote", "「凡是过去，皆为序章。」— 莎士比亚"));
        ed.apply();

        ThedayWidget2x2.updateAll(context);
        ThedayWidget4x2.updateAll(context);

        JSObject ret = new JSObject();
        ret.put("ok", true);
        call.resolve(ret);
    }
}
