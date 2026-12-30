package com.masir.app;

import android.app.*;
import android.content.*;
import android.content.pm.ServiceInfo;
import android.graphics.Color;
import android.graphics.PixelFormat;
import android.graphics.drawable.GradientDrawable;
import android.os.*;
import android.provider.Settings;
import android.view.*;
import android.webkit.*;
import android.widget.*;
import androidx.core.app.NotificationCompat;
import java.lang.ref.WeakReference;
import org.json.JSONObject;

public class BubbleService extends Service {
    public static final String ACTION_STOP="com.masir.app.STOP_BUBBLE";
    static final String PREFS="masir_bubble", KEY_PENDING="pending", CHANNEL_ID="masir_bubble_channel";
    static final int NOTIF_ID=4101;
    static volatile boolean running=false;
    static WeakReference<BubbleService> instance=new WeakReference<>(null);
    private WindowManager wm;
    private FrameLayout bubble, target, panel;
    private TextView bubbleIcon;
    private WebView web;
    private WindowManager.LayoutParams bp;
    private final Handler h=new Handler(Looper.getMainLooper());
    private boolean docked, dockLeft, targetVisible;
    private int targetX, targetY;

    @Override public IBinder onBind(Intent i){return null;}
    @Override public int onStartCommand(Intent i,int flags,int startId){
        if(i!=null && ACTION_STOP.equals(i.getAction())){
            getSharedPreferences(PREFS,MODE_PRIVATE).edit().putBoolean("dismissed",true).apply();
            FloatingBubblePlugin.notifyDismissed();stopForeground(true);stopSelf();return START_NOT_STICKY;
        }
        createChannel();
        if(Build.VERSION.SDK_INT>=34)startForeground(NOTIF_ID,notification(),ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE);
        else startForeground(NOTIF_ID,notification());
        if(!Settings.canDrawOverlays(this)){stopSelf();return START_NOT_STICKY;}
        wm=(WindowManager)getSystemService(WINDOW_SERVICE);instance=new WeakReference<>(this);
        refreshGeometry();
        if(bubble==null)showBubble();
        running=true;return START_STICKY;
    }
    private void createChannel(){
        if(Build.VERSION.SDK_INT>=26){
            NotificationManager m=(NotificationManager)getSystemService(NOTIFICATION_SERVICE);
            if(m.getNotificationChannel(CHANNEL_ID)==null)m.createNotificationChannel(new NotificationChannel(CHANNEL_ID,"حباب یادداشت سریع",NotificationManager.IMPORTANCE_MIN));
        }
    }
    private Notification notification(){
        int flags=PendingIntent.FLAG_UPDATE_CURRENT|PendingIntent.FLAG_IMMUTABLE;
        Intent open=new Intent(this,MainActivity.class).setFlags(Intent.FLAG_ACTIVITY_NEW_TASK|Intent.FLAG_ACTIVITY_SINGLE_TOP);
        Intent stop=new Intent(this,BubbleService.class).setAction(ACTION_STOP);
        return new NotificationCompat.Builder(this,CHANNEL_ID).setSmallIcon(R.drawable.ic_stat_notify)
            .setContentTitle("حباب یادداشت سریع فعال است").setContentText("برای یادداشت بزنید یا برای بستن بکشید")
            .setContentIntent(PendingIntent.getActivity(this,0,open,flags)).setOngoing(true)
            .addAction(0,"خاموش کردن",PendingIntent.getService(this,1,stop,flags)).build();
    }
    private int dp(int x){return Math.round(x*getResources().getDisplayMetrics().density);}
    private int screenWidth,screenHeight;
    private androidx.core.graphics.Insets safeInsets=androidx.core.graphics.Insets.NONE;
    private void refreshGeometry(){
        android.util.DisplayMetrics m=new android.util.DisplayMetrics();
        wm.getDefaultDisplay().getRealMetrics(m);screenWidth=m.widthPixels;screenHeight=m.heightPixels;
        if(Build.VERSION.SDK_INT>=30){
            try{
                android.graphics.Insets i=wm.getMaximumWindowMetrics().getWindowInsets().getInsetsIgnoringVisibility(
                    WindowInsets.Type.systemBars()|WindowInsets.Type.displayCutout());
                safeInsets=androidx.core.graphics.Insets.of(i.left,i.top,i.right,i.bottom);return;
            }catch(RuntimeException ignored){}
        }
        int top=0,bottom=0;
        int a=getResources().getIdentifier("status_bar_height","dimen","android");
        int b=getResources().getIdentifier("navigation_bar_height","dimen","android");
        if(a>0)top=getResources().getDimensionPixelSize(a);if(b>0)bottom=getResources().getDimensionPixelSize(b);
        safeInsets=androidx.core.graphics.Insets.of(0,top,0,bottom);
    }
    private int width(){return screenWidth;}
    private int height(){return screenHeight;}
    private androidx.core.graphics.Insets systemInsets(){return safeInsets;}
    @Override public void onConfigurationChanged(android.content.res.Configuration config){
        super.onConfigurationChanged(config);
        if(wm!=null)h.post(()->{refreshGeometry();hideTarget();if(bubble!=null)dock();});
    }
    private boolean fullDock(){return getSharedPreferences(PREFS,MODE_PRIVATE).getBoolean("fullDock",false);}
    static void refreshDock(){
        BubbleService s=instance.get();if(s!=null)s.h.post(()->{if(s.bubble!=null)s.dock();});
    }
    private WindowManager.LayoutParams screenOverlay(int w,int h,int flags){
        WindowManager.LayoutParams p=overlay(w,h,flags|WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN);
        if(Build.VERSION.SDK_INT>=30)p.setFitInsetsTypes(0);
        if(Build.VERSION.SDK_INT>=28)p.layoutInDisplayCutoutMode=WindowManager.LayoutParams.LAYOUT_IN_DISPLAY_CUTOUT_MODE_SHORT_EDGES;
        return p;
    }
    private int type(){return Build.VERSION.SDK_INT>=26?WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY:WindowManager.LayoutParams.TYPE_PHONE;}
    private GradientDrawable circle(int a,int b){
        GradientDrawable d=new GradientDrawable(GradientDrawable.Orientation.TL_BR,new int[]{a,b});
        d.setShape(GradientDrawable.OVAL);d.setStroke(dp(1),0x66ffffff);return d;
    }
    private WindowManager.LayoutParams overlay(int w,int h,int flags){
        WindowManager.LayoutParams p=new WindowManager.LayoutParams(w,h,type(),flags,PixelFormat.TRANSLUCENT);
        p.gravity=Gravity.TOP|Gravity.LEFT;return p;
    }
    private void updateBubble(){try{if(bubble!=null)wm.updateViewLayout(bubble,bp);}catch(Exception ignored){}}
    private void undock(){
        if(!docked)return;
        docked=false;bp.width=dp(56);bp.x=dockLeft?0:Math.max(0,width()-dp(56));
        bubbleIcon.setTranslationX(0);updateBubble();
    }
    private void dock(){
        dockLeft=bp.x+dp(28)<width()/2;docked=true;
        boolean full=fullDock();
        bp.width=dp(full?56:34);bp.x=dockLeft?0:Math.max(0,width()-bp.width);
        androidx.core.graphics.Insets inset=systemInsets();
        bp.y=Math.max(inset.top+dp(4),Math.min(bp.y,height()-inset.bottom-dp(60)));
        bubbleIcon.setTranslationX(full?0:(dockLeft?-dp(22):0));updateBubble();
        getSharedPreferences(PREFS,MODE_PRIVATE).edit().putBoolean("dockLeft",dockLeft).putInt("dockY",bp.y).apply();
    }
    private void showBubble(){
        bubble=new FrameLayout(this);bubble.setClipChildren(true);
        bubbleIcon=new TextView(this);bubbleIcon.setText("✎");bubbleIcon.setTextSize(25);bubbleIcon.setTextColor(Color.WHITE);
        bubbleIcon.setGravity(Gravity.CENTER);bubbleIcon.setBackground(circle(0xff9a78ff,0xff3f7bff));
        bubble.addView(bubbleIcon,new FrameLayout.LayoutParams(dp(56),dp(56)));
        bubble.setContentDescription("یادداشت سریع");
        bp=screenOverlay(dp(56),dp(56),WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE);
        SharedPreferences prefs=getSharedPreferences(PREFS,MODE_PRIVATE);
        boolean left=prefs.getBoolean("dockLeft",false);
        bp.x=left?0:width()-dp(56);bp.y=prefs.getInt("dockY",dp(220));
        bubble.setOnTouchListener(new View.OnTouchListener(){
            float x,y;int sx,sy;boolean moved,held;
            final Runnable hold=()->{held=true;showTarget();};
            public boolean onTouch(View v,MotionEvent e){
                switch(e.getActionMasked()){
                    case MotionEvent.ACTION_DOWN:
                        undock();x=e.getRawX();y=e.getRawY();sx=bp.x;sy=bp.y;moved=false;held=false;
                        h.postDelayed(hold,450);return true;
                    case MotionEvent.ACTION_MOVE:
                        float dx=e.getRawX()-x,dy=e.getRawY()-y;
                        if(Math.max(Math.abs(dx),Math.abs(dy))>dp(5)){moved=true;h.removeCallbacks(hold);showTarget();}
                        if(moved){bp.x=Math.max(0,Math.min(width()-dp(56),sx+(int)dx));bp.y=Math.max(systemInsets().top,Math.min(height()-systemInsets().bottom-dp(56),sy+(int)dy));updateBubble();
                            if(target!=null)target.setScaleX(overTarget(e.getRawX(),e.getRawY())?1.2f:1f);}
                        return true;
                    case MotionEvent.ACTION_UP:
                        h.removeCallbacks(hold);
                        boolean remove=targetVisible && overTarget(e.getRawX(),e.getRawY());hideTarget();
                        if(remove){getSharedPreferences(PREFS,MODE_PRIVATE).edit().putBoolean("dismissed",true).apply();
                            FloatingBubblePlugin.notifyDismissed();stopForeground(true);stopSelf();}
                        else {dock();if(!moved&&!held)showPanel();}
                        return true;
                    case MotionEvent.ACTION_CANCEL:h.removeCallbacks(hold);hideTarget();dock();return true;
                }return true;
            }
        });
        try{wm.addView(bubble,bp);dock();}catch(Exception e){stopSelf();}
    }
    private boolean overTarget(float x,float y){
        return targetVisible && x>=targetX-dp(8) && x<=targetX+dp(160) && y>=targetY-dp(12) && y<=targetY+dp(76);
    }
    private void showTarget(){
        if(targetVisible||wm==null)return;
        target=new FrameLayout(this);
        GradientDrawable bg=new GradientDrawable();bg.setColor(0xff401e2c);bg.setCornerRadius(dp(32));bg.setStroke(dp(1),0xffed6078);
        target.setBackground(bg);
        TextView x=new TextView(this);x.setText("×");x.setTextSize(28);x.setTextColor(Color.WHITE);
        x.setGravity(Gravity.CENTER);x.setBackground(circle(0xfffa657a,0xffc42c4d));
        FrameLayout.LayoutParams xp=new FrameLayout.LayoutParams(dp(48),dp(48),Gravity.LEFT|Gravity.CENTER_VERTICAL);xp.leftMargin=dp(8);
        target.addView(x,xp);
        TextView label=new TextView(this);label.setText("بستن حباب");label.setTextSize(13);label.setTextColor(Color.WHITE);label.setGravity(Gravity.CENTER);
        FrameLayout.LayoutParams lp=new FrameLayout.LayoutParams(dp(88),-1,Gravity.RIGHT);lp.rightMargin=dp(5);target.addView(label,lp);
        WindowManager.LayoutParams p=screenOverlay(dp(152),dp(64),WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE|WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE);
        targetX=(width()-dp(152))/2;targetY=height()-systemInsets().bottom-dp(84);p.x=targetX;p.y=targetY;
        try{wm.addView(target,p);targetVisible=true;}catch(Exception ignored){target=null;}
    }
    private void hideTarget(){if(target!=null)try{wm.removeView(target);}catch(Exception ignored){}target=null;targetVisible=false;}
    private void showPanel(){
        if(panel!=null)return;
        panel=new FrameLayout(this);panel.setBackgroundColor(0x88000000);
        web=new WebView(this);web.setBackgroundColor(Color.TRANSPARENT);
        WebSettings settings=web.getSettings();settings.setJavaScriptEnabled(true);settings.setAllowFileAccess(false);
        settings.setAllowContentAccess(false);settings.setAllowFileAccessFromFileURLs(false);settings.setAllowUniversalAccessFromFileURLs(false);
        web.setWebViewClient(new WebViewClient(){
            @Override public boolean shouldOverrideUrlLoading(WebView v,WebResourceRequest r){return true;}
            @Override public WebResourceResponse shouldInterceptRequest(WebView v,WebResourceRequest r){
                String u=r.getUrl().toString();
                if(u.startsWith("file:///android_asset/quick-note.html")||u.startsWith("data:"))return null;
                return new WebResourceResponse("text/plain","utf-8",new java.io.ByteArrayInputStream(new byte[0]));
            }
        });
        web.addJavascriptInterface(new Bridge(),"Masir");
        web.setOnKeyListener((v,key,e)->{if(key==KeyEvent.KEYCODE_BACK){if(e.getAction()==KeyEvent.ACTION_UP)web.evaluateJavascript("requestClose()",null);return true;}return false;});
        panel.addView(web,new FrameLayout.LayoutParams(-1,-1));
        WindowManager.LayoutParams p=overlay(-1,-1,WindowManager.LayoutParams.FLAG_NOT_TOUCH_MODAL);
        p.softInputMode=WindowManager.LayoutParams.SOFT_INPUT_ADJUST_RESIZE|WindowManager.LayoutParams.SOFT_INPUT_STATE_ALWAYS_HIDDEN;
        try{wm.addView(panel,p);bubble.setVisibility(View.GONE);web.loadUrl("file:///android_asset/quick-note.html");}
        catch(Exception e){hidePanel();}
    }
    public class Bridge {
        @JavascriptInterface public String state(){return BubbleNotes.state(BubbleService.this).toString();}
        @JavascriptInterface public String load(String id){return BubbleNotes.note(BubbleService.this,id).toString();}
        @JavascriptInterface public void close(){h.post(()->hidePanel());}
        @JavascriptInterface public void image(){h.post(()->{
            try{if(panel!=null)panel.setVisibility(View.GONE);startActivity(new Intent(BubbleService.this,QuickNoteImageActivity.class).addFlags(Intent.FLAG_ACTIVITY_NEW_TASK));}
            catch(Exception e){if(panel!=null)panel.setVisibility(View.VISIBLE);Toast.makeText(BubbleService.this,"انتخاب عکس ممکن نشد",Toast.LENGTH_SHORT).show();}
        });}
        @JavascriptInterface public void save(String json){h.post(()->{
            try{BubbleNotes.save(BubbleService.this,new JSONObject(json));FloatingBubblePlugin.notifyNewNote();
                Toast.makeText(BubbleService.this,"یادداشت ذخیره شد",Toast.LENGTH_SHORT).show();hidePanel();}
            catch(Exception e){if(web!=null)web.evaluateJavascript("saveFailed()",null);}
        });}
    }
    static void deliverImage(String data){
        BubbleService s=instance.get();if(s!=null)s.h.post(()->{
            if(s.panel!=null)s.panel.setVisibility(View.VISIBLE);
            if(s.web!=null && data!=null)s.web.evaluateJavascript("addImage("+JSONObject.quote(data)+")",null);
        });
    }
    private void hidePanel(){
        if(panel!=null){try{wm.removeView(panel);}catch(Exception ignored){} panel=null;}
        if(web!=null){web.removeJavascriptInterface("Masir");if(web.getParent() instanceof ViewGroup)((ViewGroup)web.getParent()).removeView(web);web.destroy();web=null;}
        if(bubble!=null)bubble.setVisibility(View.VISIBLE);
    }
    @Override public void onDestroy(){
        running=false;instance.clear();h.removeCallbacksAndMessages(null);hideTarget();hidePanel();
        if(bubble!=null)try{wm.removeView(bubble);}catch(Exception ignored){}
        bubble=null;super.onDestroy();
    }
}
