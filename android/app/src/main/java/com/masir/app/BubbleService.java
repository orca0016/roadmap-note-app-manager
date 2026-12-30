package com.masir.app;

import android.app.Notification;
import android.app.NotificationChannel;
import android.app.NotificationManager;
import android.app.PendingIntent;
import android.app.Service;
import android.content.Context;
import android.content.Intent;
import android.content.SharedPreferences;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.Typeface;
import android.graphics.drawable.GradientDrawable;
import android.os.Build;
import android.os.IBinder;
import android.provider.Settings;
import android.text.InputType;
import android.view.Gravity;
import android.view.KeyEvent;
import android.view.MotionEvent;
import android.view.View;
import android.view.WindowManager;
import android.view.inputmethod.InputMethodManager;
import android.widget.EditText;
import android.widget.FrameLayout;
import android.widget.LinearLayout;
import android.widget.TextView;
import android.widget.Toast;

import androidx.core.app.NotificationCompat;

import org.json.JSONArray;
import org.json.JSONObject;

/**
 * Foreground service that shows a draggable floating bubble above all apps.
 * Tapping the bubble opens a small native quick-note panel. Notes are stored
 * in SharedPreferences and imported by the web app when it is opened.
 */
public class BubbleService extends Service {

    public static final String ACTION_STOP = "com.masir.app.STOP_BUBBLE";
    static final String PREFS = "masir_bubble";
    static final String KEY_PENDING = "pending";
    static final String CHANNEL_ID = "masir_bubble_channel";
    static final int NOTIF_ID = 4101;

    static volatile boolean running = false;

    private WindowManager wm;
    private FrameLayout bubbleView;
    private WindowManager.LayoutParams bubbleParams;
    private FrameLayout panelView;
    private EditText input;

    @Override
    public IBinder onBind(Intent intent) {
        return null;
    }

    @Override
    public int onStartCommand(Intent intent, int flags, int startId) {
        if (intent != null && ACTION_STOP.equals(intent.getAction())) {
            stopForeground(true);
            stopSelf();
            return START_NOT_STICKY;
        }

        createChannel();
        Notification n = buildNotification();
        if (Build.VERSION.SDK_INT >= 34) {
            startForeground(NOTIF_ID, n, ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        } else {
            startForeground(NOTIF_ID, n);
        }

        if (!Settings.canDrawOverlays(this)) {
            stopSelf();
            return START_NOT_STICKY;
        }

        wm = (WindowManager) getSystemService(Context.WINDOW_SERVICE);
        if (bubbleView == null) {
            showBubble();
        }
        running = true;
        return START_STICKY;
    }

    private void createChannel() {
        if (Build.VERSION.SDK_INT >= 26) {
            NotificationManager nm = (NotificationManager) getSystemService(Context.NOTIFICATION_SERVICE);
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                NotificationChannel ch = new NotificationChannel(
                        CHANNEL_ID, "حباب یادداشت سریع", NotificationManager.IMPORTANCE_MIN);
                ch.setShowBadge(false);
                nm.createNotificationChannel(ch);
            }
        }
    }

    private Notification buildNotification() {
        Intent open = new Intent(this, MainActivity.class);
        open.setFlags(Intent.FLAG_ACTIVITY_NEW_TASK | Intent.FLAG_ACTIVITY_SINGLE_TOP);
        int piFlags = PendingIntent.FLAG_UPDATE_CURRENT | (Build.VERSION.SDK_INT >= 23 ? PendingIntent.FLAG_IMMUTABLE : 0);
        PendingIntent openPi = PendingIntent.getActivity(this, 0, open, piFlags);

        Intent stop = new Intent(this, BubbleService.class);
        stop.setAction(ACTION_STOP);
        PendingIntent stopPi = PendingIntent.getService(this, 1, stop, piFlags);

        return new NotificationCompat.Builder(this, CHANNEL_ID)
                .setSmallIcon(R.drawable.ic_stat_notify)
                .setContentTitle("حباب یادداشت سریع فعال است")
                .setContentText("برای نوشتن سریع روی دایره شناور بزنید")
                .setContentIntent(openPi)
                .setOngoing(true)
                .setPriority(NotificationCompat.PRIORITY_MIN)
                .addAction(0, "خاموش کردن", stopPi)
                .build();
    }

    private int dp(int v) {
        return Math.round(v * getResources().getDisplayMetrics().density);
    }

    private int overlayType() {
        return Build.VERSION.SDK_INT >= 26
                ? WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                : WindowManager.LayoutParams.TYPE_PHONE;
    }

    // ---------------------------------------------------------------- bubble

    private void showBubble() {
        final int size = dp(56);

        bubbleView = new FrameLayout(this);
        GradientDrawable bg = new GradientDrawable(
                GradientDrawable.Orientation.TL_BR, new int[]{0xFF8B6CFF, 0xFF3F7BFF});
        bg.setShape(GradientDrawable.OVAL);
        bg.setStroke(dp(2), 0x66FFFFFF);
        bubbleView.setBackground(bg);

        TextView icon = new TextView(this);
        icon.setText("✎");
        icon.setTextColor(Color.WHITE);
        icon.setTextSize(24);
        icon.setGravity(Gravity.CENTER);
        bubbleView.addView(icon, new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.MATCH_PARENT));

        bubbleParams = new WindowManager.LayoutParams(
                size, size, overlayType(),
                WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE
                        | WindowManager.LayoutParams.FLAG_LAYOUT_NO_LIMITS,
                PixelFormat.TRANSLUCENT);
        bubbleParams.gravity = Gravity.TOP | Gravity.START;
        bubbleParams.x = getResources().getDisplayMetrics().widthPixels - size - dp(8);
        bubbleParams.y = dp(220);

        bubbleView.setOnTouchListener(new View.OnTouchListener() {
            private int startX;
            private int startY;
            private float touchX;
            private float touchY;
            private boolean moved;

            @Override
            public boolean onTouch(View v, MotionEvent e) {
                switch (e.getActionMasked()) {
                    case MotionEvent.ACTION_DOWN:
                        startX = bubbleParams.x;
                        startY = bubbleParams.y;
                        touchX = e.getRawX();
                        touchY = e.getRawY();
                        moved = false;
                        return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx = e.getRawX() - touchX;
                        float dy = e.getRawY() - touchY;
                        if (Math.abs(dx) > dp(6) || Math.abs(dy) > dp(6)) {
                            moved = true;
                        }
                        if (moved) {
                            bubbleParams.x = startX + (int) dx;
                            bubbleParams.y = startY + (int) dy;
                            try {
                                wm.updateViewLayout(bubbleView, bubbleParams);
                            } catch (Exception ignored) {
                            }
                        }
                        return true;
                    case MotionEvent.ACTION_UP:
                        if (!moved) {
                            showPanel();
                        } else {
                            snapToEdge(size);
                        }
                        return true;
                    default:
                        return false;
                }
            }
        });

        try {
            wm.addView(bubbleView, bubbleParams);
        } catch (Exception ex) {
            stopSelf();
        }
    }

    private void snapToEdge(int size) {
        int screenW = getResources().getDisplayMetrics().widthPixels;
        int screenH = getResources().getDisplayMetrics().heightPixels;
        int centerX = bubbleParams.x + size / 2;
        bubbleParams.x = centerX < screenW / 2 ? dp(4) : screenW - size - dp(4);
        if (bubbleParams.y < dp(24)) bubbleParams.y = dp(24);
        if (bubbleParams.y > screenH - size - dp(48)) bubbleParams.y = screenH - size - dp(48);
        try {
            wm.updateViewLayout(bubbleView, bubbleParams);
        } catch (Exception ignored) {
        }
    }

    // ----------------------------------------------------------------- panel

    private void showPanel() {
        if (panelView != null) return;

        panelView = new FrameLayout(this) {
            @Override
            public boolean dispatchKeyEvent(KeyEvent event) {
                if (event.getKeyCode() == KeyEvent.KEYCODE_BACK) {
                    if (event.getAction() == KeyEvent.ACTION_UP) hidePanel();
                    return true;
                }
                return super.dispatchKeyEvent(event);
            }
        };
        panelView.setLayoutDirection(View.LAYOUT_DIRECTION_RTL);
        panelView.setBackgroundColor(0x99000000);
        panelView.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                hidePanel();
            }
        });

        LinearLayout card = new LinearLayout(this);
        card.setOrientation(LinearLayout.VERTICAL);
        card.setPadding(dp(16), dp(16), dp(16), dp(16));
        GradientDrawable cardBg = new GradientDrawable();
        cardBg.setColor(0xFF181A2E);
        cardBg.setCornerRadius(dp(22));
        cardBg.setStroke(dp(1), 0x33FFFFFF);
        card.setBackground(cardBg);
        card.setClickable(true); // swallow clicks so the backdrop doesn't close

        TextView title = new TextView(this);
        title.setText("✎  یادداشت سریع");
        title.setTextColor(Color.WHITE);
        title.setTextSize(17);
        title.setTypeface(Typeface.DEFAULT_BOLD);
        card.addView(title, new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT));

        input = new EditText(this);
        input.setHint("هر چیزی که به ذهنت می‌رسد بنویس...");
        input.setHintTextColor(0x88FFFFFF);
        input.setTextColor(Color.WHITE);
        input.setTextSize(16);
        input.setMinLines(5);
        input.setMaxLines(10);
        input.setGravity(Gravity.TOP | Gravity.START);
        input.setTextDirection(View.TEXT_DIRECTION_FIRST_STRONG);
        input.setInputType(InputType.TYPE_CLASS_TEXT
                | InputType.TYPE_TEXT_FLAG_MULTI_LINE
                | InputType.TYPE_TEXT_FLAG_CAP_SENTENCES);
        input.setPadding(dp(12), dp(12), dp(12), dp(12));
        GradientDrawable inBg = new GradientDrawable();
        inBg.setColor(0xFF23253F);
        inBg.setCornerRadius(dp(14));
        input.setBackground(inBg);
        LinearLayout.LayoutParams inLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        inLp.topMargin = dp(12);
        card.addView(input, inLp);

        LinearLayout row = new LinearLayout(this);
        row.setOrientation(LinearLayout.HORIZONTAL);
        LinearLayout.LayoutParams rowLp = new LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT);
        rowLp.topMargin = dp(12);

        TextView save = makeButton("ذخیره", 0xFF7C5CFF, Color.WHITE);
        save.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                saveNote();
            }
        });
        TextView cancel = makeButton("بستن", 0xFF2A2C48, 0xCCFFFFFF);
        cancel.setOnClickListener(new View.OnClickListener() {
            @Override
            public void onClick(View v) {
                hidePanel();
            }
        });
        LinearLayout.LayoutParams b1 = new LinearLayout.LayoutParams(0, dp(46), 2f);
        LinearLayout.LayoutParams b2 = new LinearLayout.LayoutParams(0, dp(46), 1f);
        b2.setMarginStart(dp(8));
        row.addView(save, b1);
        row.addView(cancel, b2);
        card.addView(row, rowLp);

        FrameLayout.LayoutParams cardLp = new FrameLayout.LayoutParams(
                FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT);
        cardLp.gravity = Gravity.TOP;
        cardLp.setMargins(dp(16), dp(72), dp(16), 0);
        panelView.addView(card, cardLp);

        WindowManager.LayoutParams p = new WindowManager.LayoutParams(
                WindowManager.LayoutParams.MATCH_PARENT,
                WindowManager.LayoutParams.MATCH_PARENT,
                overlayType(),
                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN
                        | WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL,
                PixelFormat.TRANSLUCENT);
        p.gravity = Gravity.TOP | Gravity.START;
        p.softInputMode = WindowManager.LayoutParams.SOFT_INPUT_STATE_VISIBLE
                | WindowManager.LayoutParams.SOFT_INPUT_ADJUST_PAN;

        try {
            wm.addView(panelView, p);
            bubbleView.setVisibility(View.GONE);
            input.requestFocus();
            input.postDelayed(new Runnable() {
                @Override
                public void run() {
                    if (input == null) return;
                    InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                    if (imm != null) imm.showSoftInput(input, InputMethodManager.SHOW_IMPLICIT);
                }
            }, 150);
        } catch (Exception ex) {
            panelView = null;
            input = null;
        }
    }

    private TextView makeButton(String label, int bgColor, int textColor) {
        TextView b = new TextView(this);
        b.setText(label);
        b.setTextColor(textColor);
        b.setTextSize(15);
        b.setTypeface(Typeface.DEFAULT_BOLD);
        b.setGravity(Gravity.CENTER);
        GradientDrawable d = new GradientDrawable();
        d.setColor(bgColor);
        d.setCornerRadius(dp(14));
        b.setBackground(d);
        return b;
    }

    private void hidePanel() {
        if (panelView != null) {
            try {
                InputMethodManager imm = (InputMethodManager) getSystemService(Context.INPUT_METHOD_SERVICE);
                if (imm != null && input != null) imm.hideSoftInputFromWindow(input.getWindowToken(), 0);
                wm.removeView(panelView);
            } catch (Exception ignored) {
            }
            panelView = null;
            input = null;
        }
        if (bubbleView != null) bubbleView.setVisibility(View.VISIBLE);
    }

    private void saveNote() {
        String text = input != null ? input.getText().toString().trim() : "";
        if (text.length() == 0) {
            hidePanel();
            return;
        }
        try {
            SharedPreferences sp = getSharedPreferences(PREFS, MODE_PRIVATE);
            JSONArray arr = new JSONArray(sp.getString(KEY_PENDING, "[]"));
            JSONObject o = new JSONObject();
            o.put("text", text);
            o.put("ts", System.currentTimeMillis());
            arr.put(o);
            sp.edit().putString(KEY_PENDING, arr.toString()).apply();
            Toast.makeText(this, "یادداشت ذخیره شد ✓", Toast.LENGTH_SHORT).show();
        } catch (Exception e) {
            Toast.makeText(this, "ذخیره نشد", Toast.LENGTH_SHORT).show();
        }
        FloatingBubblePlugin.notifyNewNote();
        hidePanel();
    }

    @Override
    public void onDestroy() {
        running = false;
        try {
            if (panelView != null) wm.removeView(panelView);
        } catch (Exception ignored) {
        }
        try {
            if (bubbleView != null) wm.removeView(bubbleView);
        } catch (Exception ignored) {
        }
        panelView = null;
        bubbleView = null;
        super.onDestroy();
    }
}
