"use client";
import { useEffect, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { Segmented, Switch, TopBar, confirmDialog, toast } from "@/components/ui/kit";
import { exportAll, importAll, wipeAll, type BackupFile } from "@/lib/db";
import { readTextFile } from "@/lib/image";
import { FloatingBubble, isAndroid, isNativeApp, saveTextFile } from "@/lib/native";
import { exactAlarmStatus, notificationPermission, requestExactAlarm, requestNotificationPermission, testNotification } from "@/lib/notify";
import { useApp } from "@/lib/store";
import { ACCENTS, type ThemeMode } from "@/lib/types";
import { cn, faNum, todayKey } from "@/lib/utils";

function Section({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <section className="mb-5">
      <div className="mb-2 flex items-center gap-2 px-1 text-sm font-extrabold">
        <Icon name={icon} size={17} className="text-accent" /> {title}
      </div>
      <div className="card space-y-4 p-4">{children}</div>
    </section>
  );
}

function Row({ title, hint, children }: { title: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex items-center gap-3">
      <div className="min-w-0 flex-1">
        <div className="text-sm font-bold">{title}</div>
        {hint && <div className="text-muted mt-0.5 text-xs leading-5">{hint}</div>}
      </div>
      {children}
    </div>
  );
}

export function SettingsView() {
  const { settings, setSettings, boards, notes, reminders } = useApp();
  const [perm, setPerm] = useState("…");
  const [exact, setExact] = useState("…");
  const [bubbleOk, setBubbleOk] = useState<boolean | null>(null);

  const refresh = async () => {
    setPerm(await notificationPermission());
    setExact(await exactAlarmStatus());
    if (isAndroid()) {
      try {
        setBubbleOk((await FloatingBubble.hasPermission()).granted);
      } catch {
        setBubbleOk(false);
      }
    }
  };
  useEffect(() => {
    void refresh();
  }, []);

  const toggleBubble = async (on: boolean) => {
    if (!isAndroid()) return toast("حباب شناور فقط در نسخه اندروید کار می‌کند");
    try {
      if (!on) {
        await FloatingBubble.stop();
        setSettings({ bubbleEnabled: false });
        return;
      }
      const { granted } = await FloatingBubble.hasPermission();
      if (!granted) {
        toast("اجازه «نمایش روی سایر برنامه‌ها» را روشن کن و به اپ برگرد");
        setSettings({ bubbleEnabled: true });
        await FloatingBubble.requestPermission();
        return;
      }
      await FloatingBubble.start();
      setSettings({ bubbleEnabled: true });
      toast("حباب فعال شد ✍️");
    } catch {
      toast("فعال‌سازی حباب ممکن نشد");
    }
    void refresh();
  };

  const doExport = async () => {
    try {
      const data = await exportAll();
      await saveTextFile(`masir-backup-${todayKey()}.json`, JSON.stringify(data));
      toast("پشتیبان آماده شد");
    } catch {
      toast("خطا در ساخت پشتیبان");
    }
  };
  const doImport = async () => {
    const txt = await readTextFile();
    if (!txt) return;
    try {
      const data = JSON.parse(txt) as BackupFile;
      if (data.app !== "masir") throw new Error();
      if (!(await confirmDialog("اطلاعات فعلی با فایل پشتیبان جایگزین می‌شود. ادامه می‌دهی؟"))) return;
      await importAll(data);
      await useApp.getState().init();
      toast("بازیابی انجام شد ✅");
    } catch {
      toast("فایل پشتیبان معتبر نیست");
    }
  };
  const doWipe = async () => {
    if (!(await confirmDialog("همه رود‌مپ‌ها، یادداشت‌ها و یادآورها برای همیشه پاک شود؟"))) return;
    if (!(await confirmDialog("آخرین هشدار: این کار قابل بازگشت نیست!"))) return;
    await wipeAll();
    await useApp.getState().init();
    toast("همه چیز پاک شد");
  };

  return (
    <div className="flex h-full flex-col">
      <TopBar title="تنظیمات" sub="ظاهر، اعلان‌ها، حباب شناور و داده‌ها" />
      <div className="min-h-0 flex-1 overflow-y-auto px-4 pb-32">
        <Section icon="palette" title="ظاهر و تم">
          <Segmented<ThemeMode>
            value={settings.theme}
            onChange={(v) => setSettings({ theme: v })}
            options={[
              { value: "dark", label: <span className="flex items-center justify-center gap-1.5"><Icon name="moon" size={15} /> تیره</span> },
              { value: "light", label: <span className="flex items-center justify-center gap-1.5"><Icon name="sun" size={15} /> روشن</span> },
              { value: "system", label: "سیستم" },
            ]}
          />
          <div>
            <div className="label">رنگ اصلی</div>
            <div className="flex flex-wrap gap-3">
              {Object.entries(ACCENTS).map(([k, a]) => (
                <button key={k} onClick={() => setSettings({ accent: k })} className="flex flex-col items-center gap-1.5">
                  <span
                    className={cn("flex h-11 w-11 items-center justify-center rounded-2xl border-2", settings.accent === k ? "border-white scale-110" : "border-transparent")}
                    style={{ background: `linear-gradient(135deg, ${a.a}, ${a.b})` }}
                  >
                    {settings.accent === k && <Icon name="check" size={18} stroke={3} className="text-white" />}
                  </span>
                  <span className="text-muted text-[10px] font-bold">{a.name}</span>
                </button>
              ))}
            </div>
          </div>
          <Row title="حالت AMOLED" hint="پس‌زمینه کاملاً مشکی در تم تیره (صرفه‌جویی باتری)">
            <Switch checked={settings.amoled} onChange={(v) => setSettings({ amoled: v })} />
          </Row>
          <div>
            <div className="label">اندازه نوشته‌ها ({faNum(Math.round(settings.fontScale * 100))}٪)</div>
            <input type="range" min={0.85} max={1.35} step={0.05} value={settings.fontScale} onChange={(e) => setSettings({ fontScale: Number(e.target.value) })} className="accent-accent w-full" dir="ltr" />
          </div>
          <Row title="لرزش (Haptics)" hint="بازخورد لمسی هنگام کارهایی مثل تغییر وضعیت مرحله">
            <Switch checked={settings.haptics} onChange={(v) => setSettings({ haptics: v })} />
          </Row>
        </Section>

        <Section icon="note" title="ویرایشگر و برد">
          <div>
            <div className="label">جهت پیش‌فرض متن</div>
            <Segmented value={settings.editorDir} onChange={(v) => setSettings({ editorDir: v })} options={[{ value: "rtl", label: "راست‌به‌چپ (فارسی)" }, { value: "ltr", label: "چپ‌به‌راست (LTR)" }]} />
          </div>
          <Row title="چسبیدن به شبکه در برد"><Switch checked={settings.snapGrid} onChange={(v) => setSettings({ snapGrid: v })} /></Row>
          <Row title="نمایش شبکه نقطه‌ای"><Switch checked={settings.showGrid} onChange={(v) => setSettings({ showGrid: v })} /></Row>
          <Row title="نقشه کوچک (Minimap)"><Switch checked={settings.showMinimap} onChange={(v) => setSettings({ showMinimap: v })} /></Row>
        </Section>

        <Section icon="bell" title="اعلان‌ها و یادآورها">
          <Row title="اجازه اعلان" hint={perm === "granted" ? "فعال است ✅" : perm === "denied" ? "رد شده؛ از تنظیمات گوشی فعال کن" : "هنوز اجازه داده نشده"}>
            {perm !== "granted" && (
              <button className="btn btn-primary !px-3 !py-2 text-xs" onClick={async () => { await requestNotificationPermission(); void refresh(); }}>
                درخواست
              </button>
            )}
          </Row>
          {isNativeApp() && (
            <Row title="هشدار دقیق (Exact alarm)" hint={exact === "granted" ? "فعال است ✅ — اعلان‌ها سر ساعت می‌آیند" : "برای دقیق بودن زمان اعلان در اندروید ۱۲+ لازم است"}>
              {exact !== "granted" && exact !== "n/a" && (
                <button className="btn !px-3 !py-2 text-xs" onClick={async () => { await requestExactAlarm(); void refresh(); }}>
                  باز کردن
                </button>
              )}
            </Row>
          )}
          <button className="btn w-full" onClick={async () => { await testNotification(); toast("تا ۳ ثانیه دیگر اعلان آزمایشی می‌رسد"); }}>
            <Icon name="bell" size={17} /> ارسال اعلان آزمایشی
          </button>
          <p className="text-muted text-xs leading-6">یادآورها توسط سیستم‌عامل زمان‌بندی می‌شوند، پس حتی وقتی اپ بسته است هم اعلان می‌آید و بعد از ری‌استارت گوشی هم باقی می‌مانند.</p>
        </Section>

        <Section icon="bubble" title="حباب یادداشت سریع">
          <Row title="دایره شناور روی صفحه" hint={isAndroid() ? "یک دایره شناور که روی همه برنامه‌ها می‌ماند؛ با لمس آن، پنجره نوشتن یادداشت باز می‌شود." : "این قابلیت فقط در اپ اندروید (APK) فعال است."}>
            <Switch checked={settings.bubbleEnabled} onChange={toggleBubble} />
          </Row>
          {isAndroid() && (
            <Row title="نمایش حباب کنار صفحه" hint="حباب کامل یا نیم‌دایره کنار لبه صفحه قرار می‌گیرد.">
              <Segmented value={settings.bubbleDock} onChange={(v) => {
                setSettings({ bubbleDock: v });
                void FloatingBubble.setDockMode({ mode: v }).catch(() => toast("تغییر حالت حباب ممکن نشد"));
              }} options={[{ value: "half", label: "نیمه" }, { value: "full", label: "کامل" }]} />
            </Row>
          )}
          {isAndroid() && bubbleOk === false && (
            <div className="bg-warn/10 text-warn rounded-xl p-3 text-xs leading-6">
              اجازه «نمایش روی سایر برنامه‌ها» هنوز داده نشده. سوییچ را روشن کن تا صفحه تنظیمات باز شود، اجازه را بده و دوباره به اپ برگرد.
            </div>
          )}
          <p className="text-muted text-xs leading-6">در پنجره حباب می‌توانی دفترچه را انتخاب کنی، یادداشت قبلی را ویرایش کنی و عکس اضافه کنی. برای بستن حباب، آن را نگه دار و به × بکش.</p>
        </Section>

        <Section icon="shield" title="داده‌ها و پشتیبان">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              ["رود‌مپ", boards.length],
              ["یادداشت", notes.length],
              ["یادآور", reminders.length],
            ].map(([l, n]) => (
              <div key={l as string} className="bg-surface2 rounded-2xl py-3">
                <div className="text-xl font-extrabold">{faNum(n as number)}</div>
                <div className="text-muted text-[11px]">{l}</div>
              </div>
            ))}
          </div>
          <div className="grid grid-cols-2 gap-2.5">
            <button className="btn" onClick={doExport}><Icon name="download" size={17} /> خروجی پشتیبان</button>
            <button className="btn" onClick={doImport}><Icon name="upload" size={17} /> بازیابی</button>
          </div>
          <button className="btn btn-danger w-full" onClick={doWipe}><Icon name="trash" size={17} /> پاک کردن همه داده‌ها</button>
        </Section>

        <Section icon="info" title="درباره اپ">
          <div className="flex items-center gap-3">
            <img src="./app-icon.png" alt="" className="h-14 w-14 rounded-2xl" />
            <div>
              <div className="text-lg font-extrabold">مسیر</div>
              <div className="text-muted text-xs">نسخه ۱.۰.۰ • رود‌مپ، یادداشت و برنامه‌ریزی</div>
            </div>
          </div>
          <p className="text-muted text-xs leading-6">
            این اپ ۱۰۰٪ آفلاین است: همه داده‌ها فقط روی همین دستگاه (IndexedDB) ذخیره می‌شوند، هیچ درخواست شبکه‌ای ارسال نمی‌شود و حتی فونت‌ها داخل اپ قرار دارند.
          </p>
        </Section>
      </div>
    </div>
  );
}
