package com.theday.calendar;

import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.content.BroadcastReceiver;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.os.Build;
import androidx.core.app.NotificationCompat;

import java.util.Calendar;

public class DailyReminderReceiver extends BroadcastReceiver {
    private static final String CHANNEL_ID = "theday_daily_tear";

    @Override
    public void onReceive(Context context, Intent intent) {
        if (intent == null) return;
        SharedPreferences prefs = context.getSharedPreferences(DailyReminderPlugin.PREFS_NAME, Context.MODE_PRIVATE);
        boolean enabled = prefs.getBoolean("enabled", false);
        int hour = prefs.getInt("hour", 8);
        int minute = prefs.getInt("minute", 0);

        String action = intent.getAction();
        if (Intent.ACTION_BOOT_COMPLETED.equals(action)) {
            if (enabled) {
                DailyReminderPlugin.scheduleNext(context, hour, minute);
            }
            return;
        }

        if (!enabled) return;

        // 排好明天的下一次提醒
        DailyReminderPlugin.scheduleNext(context, hour, minute);

        // 智能检查：如果用户今天已经撕过日历，则静默不打扰
        SharedPreferences widgetPrefs = context.getSharedPreferences(ThedayWidgetHelper.PREFS_NAME, Context.MODE_PRIVATE);
        String realCurrentDate = widgetPrefs.getString("realCurrentDate", "");
        Calendar cal = Calendar.getInstance();
        String todayKey = ThedayLunar.toDateKey(
            cal.get(Calendar.YEAR),
            cal.get(Calendar.MONTH) + 1,
            cal.get(Calendar.DAY_OF_MONTH)
        );
        int pending = (realCurrentDate == null || realCurrentDate.trim().isEmpty())
            ? 1
            : Math.max(0, ThedayLunar.diffDays(realCurrentDate, todayKey));

        if (pending <= 0) {
            return;
        }

        NotificationManager nm = (NotificationManager) context.getSystemService(Context.NOTIFICATION_SERVICE);
        if (nm == null) return;

        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            NotificationChannel ch = new NotificationChannel(
                CHANNEL_ID,
                "每日撕页轻提醒",
                NotificationManager.IMPORTANCE_DEFAULT
            );
            ch.setDescription("仅在今日尚未撕下旧日历页时温和提醒");
            nm.createNotificationChannel(ch);
        }

        Intent launch = new Intent(context, MainActivity.class);
        launch.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_CLEAR_TOP);
        int flags = PendingIntent.FLAG_UPDATE_CURRENT;
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.M) {
            flags |= PendingIntent.FLAG_IMMUTABLE;
        }
        PendingIntent contentPi = PendingIntent.getActivity(context, 2049, launch, flags);

        String body = pending == 1
            ? "昨天的一页还在等你亲手撕下，迎接今天吧。"
            : ("有 " + pending + " 页旧日历等你亲手撕下，来开启今天吧。");

        NotificationCompat.Builder builder = new NotificationCompat.Builder(context, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("Theday · 新的一页到了")
            .setContentText(body)
            .setAutoCancel(true)
            .setContentIntent(contentPi)
            .setPriority(NotificationCompat.PRIORITY_DEFAULT);

        nm.notify(2049, builder.build());
    }
}
