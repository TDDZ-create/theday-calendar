package com.theday.calendar;

import android.app.PendingIntent;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.graphics.Color;
import android.os.Build;
import android.view.View;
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

    private static class ComputedEvent {
        String prefix;
        String value;
        String shortTitle;
        String shortVal;
    }

    private static ComputedEvent computeLiveEvent(SharedPreferences prefs, int year, String todayKey) {
        String title = prefs.getString("pinnedTitle", "");
        String evDate = prefs.getString("pinnedDate", "");
        String kind = prefs.getString("pinnedKind", "countdown");
        boolean repeatYearly = prefs.getBoolean("pinnedRepeatYearly", false);

        ComputedEvent out = new ComputedEvent();
        if (title == null || title.trim().isEmpty() || evDate == null || evDate.trim().isEmpty()) {
            // 默认倒数次年新年
            int nextYear = year + 1;
            String ny = ThedayLunar.toDateKey(nextYear, 1, 1);
            int rem = ThedayLunar.diffDays(todayKey, ny);
            out.prefix = "距离 " + nextYear + " 新年";
            out.value = rem > 0 ? (rem + " 天") : "今天 ✦";
            out.shortTitle = "距新年";
            out.shortVal = rem > 0 ? (rem + "天") : "今天";
            return out;
        }

        String shortName = title.length() > 5 ? title.substring(0, 5) : title;
        if ("anniversary".equals(kind)) {
            int delta = ThedayLunar.diffDays(evDate, todayKey);
            if (delta >= 0) {
                int nth = delta + 1;
                out.prefix = title + " · 第";
                out.value = nth + " 天";
                out.shortTitle = shortName;
                out.shortVal = nth + "天";
            } else {
                int rem = -delta;
                out.prefix = "距离 " + title;
                out.value = rem + " 天";
                out.shortTitle = shortName;
                out.shortVal = rem + "天";
            }
            return out;
        }

        String targetKey = evDate;
        if (repeatYearly) {
            try {
                String[] parts = evDate.split("-");
                int mm = Integer.parseInt(parts[1]);
                int dd = Integer.parseInt(parts[2]);
                String cand = makeSafeDate(year, mm, dd);
                if (ThedayLunar.diffDays(todayKey, cand) < 0) {
                    cand = makeSafeDate(year + 1, mm, dd);
                }
                targetKey = cand;
            } catch (Exception ignored) {}
        }

        int rem = ThedayLunar.diffDays(todayKey, targetKey);
        if (rem > 0) {
            out.prefix = "距离 " + title;
            out.value = rem + " 天";
            String s = "距" + title;
            out.shortTitle = s.length() > 5 ? s.substring(0, 5) : s;
            out.shortVal = rem + "天";
        } else if (rem == 0) {
            out.prefix = title;
            out.value = "今天 ✦";
            out.shortTitle = shortName;
            out.shortVal = "今天";
        } else {
            int passed = -rem;
            out.prefix = title + " 已过";
            out.value = passed + " 天";
            out.shortTitle = shortName;
            out.shortVal = "+" + passed + "天";
        }
        return out;
    }

    private static String makeSafeDate(int y, int m, int d) {
        Calendar c = Calendar.getInstance();
        c.clear();
        c.set(y, m - 1, 1);
        int maxD = c.getActualMaximum(Calendar.DAY_OF_MONTH);
        return ThedayLunar.toDateKey(y, m, Math.min(d, maxD));
    }

    private static int computeLivePending(SharedPreferences prefs, String todayKey) {
        String realCurrentDate = prefs.getString("realCurrentDate", "");
        if (realCurrentDate == null || realCurrentDate.trim().isEmpty()) {
            return 0;
        }
        return Math.max(0, ThedayLunar.diffDays(realCurrentDate, todayKey));
    }

    public static void bind2x2(Context context, RemoteViews views) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Calendar cal = Calendar.getInstance();
        int y = cal.get(Calendar.YEAR);
        int m = cal.get(Calendar.MONTH) + 1;
        int d = cal.get(Calendar.DAY_OF_MONTH);
        String todayKey = ThedayLunar.toDateKey(y, m, d);

        String theme = prefs.getString("theme", "ivory");
        String month = m + "月";
        String weekday = WEEKDAYS[cal.get(Calendar.DAY_OF_WEEK) - 1];
        String day = String.format(Locale.US, "%02d", d);
        String lunar = ThedayLunar.getLunarFull(y, m, d);
        int pending = computeLivePending(prefs, todayKey);
        ComputedEvent ev = computeLiveEvent(prefs, y, todayKey);

        applyThemeColors(views, theme, false);
        views.setTextViewText(R.id.w2_month, month + " · " + weekday);
        if (pending > 0) {
            views.setViewVisibility(R.id.w2_pending, View.VISIBLE);
            views.setTextViewText(R.id.w2_pending, "● 待撕" + pending);
        } else {
            views.setViewVisibility(R.id.w2_pending, View.GONE);
        }
        views.setTextViewText(R.id.w2_day, day);
        views.setTextViewText(R.id.w2_lunar, lunar);
        views.setTextViewText(R.id.w2_event_title, ev.shortTitle);
        views.setTextViewText(R.id.w2_event_val, ev.shortVal);
        views.setOnClickPendingIntent(R.id.widget_root, createLaunchIntent(context));
    }

    public static void bind4x2(Context context, RemoteViews views) {
        SharedPreferences prefs = context.getSharedPreferences(PREFS_NAME, Context.MODE_PRIVATE);
        Calendar cal = Calendar.getInstance();
        int y = cal.get(Calendar.YEAR);
        int m = cal.get(Calendar.MONTH) + 1;
        int d = cal.get(Calendar.DAY_OF_MONTH);
        String todayKey = ThedayLunar.toDateKey(y, m, d);

        String theme = prefs.getString("theme", "ivory");
        String weekday = WEEKDAYS[cal.get(Calendar.DAY_OF_WEEK) - 1];
        String day = String.format(Locale.US, "%02d", d);
        String lunar = ThedayLunar.getLunarFull(y, m, d);
        int pending = computeLivePending(prefs, todayKey);
        ComputedEvent ev = computeLiveEvent(prefs, y, todayKey);
        String quote = fallback(prefs.getString("quote", ""), "「凡是过去，皆为序章。」— 莎士比亚");

        applyThemeColors(views, theme, true);
        views.setTextViewText(R.id.w4_meta, y + " · " + m + "月 · " + weekday);
        views.setTextViewText(R.id.w4_day, day);
        views.setTextViewText(R.id.w4_lunar, lunar);
        if (pending > 0) {
            views.setViewVisibility(R.id.w4_pending, View.VISIBLE);
            views.setTextViewText(R.id.w4_pending, "● 待撕 " + pending + " 页");
        } else {
            views.setViewVisibility(R.id.w4_pending, View.GONE);
        }
        views.setTextViewText(R.id.w4_event_label, ev.prefix);
        views.setTextViewText(R.id.w4_event_val, ev.value);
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
            views.setTextColor(R.id.w4_pending, accentColor);
            views.setTextColor(R.id.w4_event_label, mutedColor);
            views.setTextColor(R.id.w4_event_val, accentColor);
            views.setTextColor(R.id.w4_quote, mutedColor);
            views.setInt(R.id.w4_badge, "setBackgroundResource", badgeRes);
        } else {
            views.setTextColor(R.id.w2_month, mutedColor);
            views.setTextColor(R.id.w2_pending, accentColor);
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
