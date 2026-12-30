package com.theday.calendar;

import android.os.Bundle;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    @Override
    public void onCreate(Bundle savedInstanceState) {
        registerPlugin(MirrorUpdaterPlugin.class);
        registerPlugin(ThedayWidgetPlugin.class);
        registerPlugin(DailyReminderPlugin.class);
        super.onCreate(savedInstanceState);
    }
}
