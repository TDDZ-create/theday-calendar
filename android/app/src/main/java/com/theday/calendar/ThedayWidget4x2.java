package com.theday.calendar;

import android.appwidget.AppWidgetManager;
import android.appwidget.AppWidgetProvider;
import android.content.ComponentName;
import android.content.Context;
import android.widget.RemoteViews;

public class ThedayWidget4x2 extends AppWidgetProvider {
    @Override
    public void onUpdate(Context context, AppWidgetManager appWidgetManager, int[] appWidgetIds) {
        for (int id : appWidgetIds) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_theday_4x2);
            ThedayWidgetHelper.bind4x2(context, views);
            appWidgetManager.updateAppWidget(id, views);
        }
    }

    public static void updateAll(Context context) {
        AppWidgetManager mgr = AppWidgetManager.getInstance(context);
        int[] ids = mgr.getAppWidgetIds(new ComponentName(context, ThedayWidget4x2.class));
        if (ids == null || ids.length == 0) return;
        for (int id : ids) {
            RemoteViews views = new RemoteViews(context.getPackageName(), R.layout.widget_theday_4x2);
            ThedayWidgetHelper.bind4x2(context, views);
            mgr.updateAppWidget(id, views);
        }
    }
}
