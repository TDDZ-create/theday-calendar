package com.theday.calendar;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.widget.RemoteViews;

import java.util.Calendar;
import java.util.Locale;

public class ThedayWidgetHelper {
    public static final String PREFS_NAME = "theday_widget_prefs";

    private static final String[] WEEKDAYS = {"周日", "周一", "周二", "周三", "周四", "周五", "周六"};

    public static PendingIntent createLaunchIntent(Context context) {
        Intent intent = new Intent(context, MainActivity.class);
        intent.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        return PendingIntent.getActivity(context, 0, intent, flags);
    }

    public static void bind2x2(Context context, RemoteViews views) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Calendar cal = Calendar.getInstance();

        String theme = prefs.getString("theme", "ivory");
        String month = fallback(prefs.getString("month", ""), (cal.get(Calendar.MONTH) + 1) + "月");
        String weekday = fallback(prefs.getString("weekday", ""), WEEKDAYS[cal.get(Calendar.DAY_OF_WEEK) - 1]);
        String day = fallback(prefs.getString("day", ""), String.format(Locale.US, "%02d", cal.get(Calendar.DAY_OF_MONTH)));
        String lunar = fallback(prefs.getString("lunar", ""), "点击进入撕页");
        String shortTitle = fallback(prefs.getString("eventShortTitle", ""), "Theday");
        String shortVal = fallback(prefs.getString("eventShortVal", ""), "今日");

        applyThemeColors(views, theme, false);
        views.setTextViewText(R.id.w2_month, month);
        views.setTextViewText(R.id.w2_weekday, weekday);
        views.setTextViewText(R.id.w2_day, day);
        views.setTextViewText(R.id.w2_lunar, lunar);
        views.setTextViewText(R.id.w2_event_title, shortTitle);
        views.setTextViewText(R.id.w2_event_val, shortVal);
        views.setOnClickPendingIntent(R.id.widget_root, createLaunchIntent(context));
    }

    public static void bind4x2(Context context, RemoteViews views) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Calendar cal = Calendar.getInstance();

        String theme = prefs.getString("theme", "ivory");
        String year = fallback(prefs.getString("year", ""), String.valueOf(cal.get(Calendar.YEAR)));
        String month = fallback(prefs.getString("month", ""), (cal.get(Calendar.MONTH) + 1) + "月");
        String weekday = fallback(prefs.getString("weekday", ""), WEEKDAYS[cal.get(Calendar.DAY_OF_WEEK) - 1]);
        String day = fallback(prefs.getString("day", ""), String.format(Locale.US, "%02d", cal.get(Calendar.DAY_OF_MONTH)));
        String lunar = fallback(prefs.getString("lunar", ""), "");
        String prefix = fallback(prefs.getString("eventPrefix", ""), "点此打开 Theday");
        String num = prefs.getString("eventNum", "");
        String unit = prefs.getString("eventUnit", "");
        String quote = fallback(prefs.getString("quote", ""), "「凡是过去，皆为序章。」— 莎士比亚");

        applyThemeColors(views, theme, true);
        views.setTextViewText(R.id.w4_meta, year + " · " + month + " · " + weekday);
        views.setTextViewText(R.id.w4_day, day);
        views.setTextViewText(R.id.w4_lunar, lunar);
        views.setTextViewText(R.id.w4_event_label, prefix);
        views.setTextViewText(R.id.w4_event_val, (num.isEmpty() ? "手撕日历" : (num + " " + unit)).trim());
        views.setTextViewText(R.id.w4_quote, quote);
        views.setOnClickPendingIntent(R.id.widget_root, createLaunchIntent(context));
    }

    private static void applyThemeColors(RemoteViews views, String theme, boolean is4x2) {
        int bgRes = R.drawable.bg_widget_ivory;
        int inkColor = Color.parseColor("#18181B");
        int mutedColor = Color.parseColor("#71717A");
        int accentColor = Color.parseColor("#C2412D");
        int badgeRes = R.drawable.bg_widget_badge_ivory;

        if ("mist".equals(theme)) {
            bgRes = R.drawable.bg_widget_mist;
            inkColor = Color.parseColor("#161B22");
            mutedColor = Color.parseColor("#64748B");
            accentColor = Color.parseColor("#2563EB");
            badgeRes = R.drawable.bg_widget_badge_mist;
        } else if ("charcoal".equals(theme)) {
            bgRes = R.drawable.bg_widget_charcoal;
            inkColor = Color.parseColor("#F3F3EE");
            mutedColor = Color.parseColor("#9CA3AF");
            accentColor = Color.parseColor("#E07A5F");
            badgeRes = R.drawable.bg_widget_badge_charcoal;
        }

        views.setInt(R.id.widget_root, "setBackgroundResource", bgRes);

        if (is4x2) {
            views.setTextColor(R.id.w4_meta, mutedColor);
            views.setTextColor(R.id.w4_day, inkColor);
            views.setTextColor(R.id.w4_lunar, mutedColor);
            views.setTextColor(R.id.w4_event_label, mutedColor);
            views.setTextColor(R.id.w4_event_val, accentColor);
            views.setTextColor(R.id.w4_quote, mutedColor);
            views.setInt(R.id.w4_badge, "setBackgroundResource", badgeRes);
        } else {
            views.setTextColor(R.id.w2_month, mutedColor);
            views.setTextColor(R.id.w2_weekday, mutedColor);
            views.setTextColor(R.id.w2_day, inkColor);
            views.setTextColor(R.id.w2_lunar, mutedColor);
            views.setTextColor(R.id.w2_event_title, inkColor);
            views.setTextColor(R.id.w2_event_val, accentColor);
        }
    }

    private static String fallback(String value, String def) {
        return (value == null || value.trim().isEmpty()) ? def : value;
    }
}
