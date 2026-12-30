package com.masir.app;

import android.graphics.Rect;
import android.os.Build;
import android.os.Bundle;
import android.view.View;
import android.view.ViewTreeObserver;
import android.webkit.WebView;
import androidx.core.view.ViewCompat;
import androidx.core.view.WindowInsetsCompat;
import com.getcapacitor.BridgeActivity;

public class MainActivity extends BridgeActivity {
    private ViewTreeObserver.OnGlobalLayoutListener imeListener;
    private int lastHeight = -1;

    @Override public void onCreate(Bundle savedInstanceState) {
        registerPlugin(FloatingBubblePlugin.class);
        super.onCreate(savedInstanceState);
        View decor = getWindow().getDecorView();
        imeListener = () -> updateKeyboardViewport();
        decor.getViewTreeObserver().addOnGlobalLayoutListener(imeListener);
    }

    private void updateKeyboardViewport() {
        if (getBridge() == null || getBridge().getWebView() == null) return;
        WebView web = getBridge().getWebView();
        WindowInsetsCompat insets = ViewCompat.getRootWindowInsets(web);
        boolean visible = insets != null && insets.isVisible(WindowInsetsCompat.Type.ime());
        int height = 0;
        if (visible && web.getHeight() > 0) {
            int[] location = new int[2];
            web.getLocationOnScreen(location);
            int bottom;
            if (Build.VERSION.SDK_INT >= 30) {
                Rect bounds = getWindowManager().getCurrentWindowMetrics().getBounds();
                bottom = bounds.bottom - insets.getInsets(WindowInsetsCompat.Type.ime()).bottom;
            } else {
                Rect frame = new Rect();
                getWindow().getDecorView().getWindowVisibleDisplayFrame(frame);
                bottom = frame.bottom;
            }
            height = Math.max(0, Math.min(web.getHeight(), bottom - location[1]));
        }
        if (height == lastHeight) return;
        lastHeight = height;
        float density = getResources().getDisplayMetrics().density;
        int cssHeight = height > 0 ? Math.round(height / density) : 0;
        web.evaluateJavascript("window.dispatchEvent(new CustomEvent('masir-ime',{detail:" + cssHeight + "}))", null);
    }

    @Override public void onDestroy() {
        if (imeListener != null) {
            ViewTreeObserver observer = getWindow().getDecorView().getViewTreeObserver();
            if (observer.isAlive()) observer.removeOnGlobalLayoutListener(imeListener);
        }
        super.onDestroy();
    }
}
