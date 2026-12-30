"use client";
import { EditorContent, useEditor, type Editor } from "@tiptap/react";
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { Icon, type IconName } from "@/components/ui/Icon";
import { toast } from "@/components/ui/kit";
import { pickImage } from "@/lib/image";
import { openExternal } from "@/lib/native";
import { cn } from "@/lib/utils";
import { DrawingPad } from "./DrawingPad";
import { buildExtensions } from "./extensions";

const FONTS = [
  { label: "وزیرمتن", v: "Vazirmatn Variable, sans-serif" },
  { label: "سیستم", v: "system-ui, sans-serif" },
  { label: "سریف", v: "Georgia, Times New Roman, serif" },
  { label: "مونو", v: "ui-monospace, Menlo, Consolas, monospace" },
  { label: "دست‌نویس", v: "Comic Sans MS, cursive" },
  { label: "تاهوما", v: "Tahoma, sans-serif" },
];
const SIZES = [12, 14, 16, 18, 20, 24, 28, 32, 40, 48];
const TEXT_COLORS = ["#ef4444", "#f97316", "#f59e0b", "#22c55e", "#06b6d4", "#3b82f6", "#8b5cf6", "#ec4899", "#9ca3af", "#ffffff", "#111827"];
const HL_COLORS = ["#fde68a", "#bbf7d0", "#bfdbfe", "#fbcfe8", "#ddd6fe", "#fed7aa", "#fecaca"];
const LANGS = ["javascript", "typescript", "python", "html", "css", "java", "kotlin", "cpp", "csharp", "go", "rust", "php", "sql", "bash", "json", "plaintext"];

type PanelId = "text" | "para" | "insert" | "link" | "code" | "table" | null;

function Btn({
  icon,
  label,
  active,
  onClick,
  disabled,
  wide,
}: {
  icon?: IconName;
  label?: ReactNode;
  active?: boolean;
  onClick: () => void;
  disabled?: boolean;
  wide?: boolean;
}) {
  return (
    <button
      type="button"
      disabled={disabled}
      onMouseDown={(e) => e.preventDefault()}
      onClick={onClick}
      className={cn("icon-btn !h-10 shrink-0 text-sm font-bold", wide ? "!w-auto px-3" : "!w-10", active && "active", disabled && "opacity-40")}
    >
      {icon && <Icon name={icon} size={19} />}
      {label}
    </button>
  );
}

const Sep = () => <div className="bg-line mx-1 h-6 w-px shrink-0" />;

function PanelRow({ title, children }: { title?: string; children: ReactNode }) {
  return (
    <div className="mb-2.5">
      {title && <div className="text-muted mb-1.5 text-[11px] font-bold">{title}</div>}
      <div className="no-scrollbar flex items-center gap-1.5 overflow-x-auto pb-0.5">{children}</div>
    </div>
  );
}

function normalizeUrl(u: string) {
  const t = u.trim();
  if (!t) return "";
  if (/^(https?:|mailto:|tel:)/i.test(t)) return t;
  return "https://" + t;
}

export function RichEditor({
  value,
  onChange,
  placeholder = "اینجا بنویس...",
  dir = "rtl",
  autofocus = false,
  toolbarOffset = false,
}: {
  value: string;
  onChange: (html: string) => void;
  placeholder?: string;
  dir?: "rtl" | "ltr";
  autofocus?: boolean;
  toolbarOffset?: boolean;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const [panel, setPanel] = useState<PanelId>(null);
  const [drawOpen, setDrawOpen] = useState(false);
  const [linkUrl, setLinkUrl] = useState("");
  const onChangeRef = useRef(onChange);
  onChangeRef.current = onChange;
  const extensions = useMemo(() => buildExtensions(placeholder), [placeholder]);

  const editor = useEditor({
    extensions,
    content: value,
    immediatelyRender: false,
    autofocus: autofocus ? "end" : false,
    editorProps: {
      attributes: { class: "rte", dir, spellcheck: "false", autocorrect: "off", autocapitalize: "off" },
    },
    onUpdate: ({ editor: e }) => onChangeRef.current(e.getHTML()),
  });

  // close panels on outside editing
  useEffect(() => {
    if (!editor) return;
    const h = () => setPanel((p) => (p === "link" ? p : p));
    editor.on("selectionUpdate", h);
    return () => {
      editor.off("selectionUpdate", h);
    };
  }, [editor]);

  useEffect(() => {
    if (!editor) return;
    let frame = 0;
    const reveal = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(() => {
        if (!editor.isFocused || !scrollRef.current) return;
        try {
          const box = scrollRef.current;
          const caret = editor.view.coordsAtPos(editor.state.selection.head);
          const rect = box.getBoundingClientRect();
          if (caret.bottom > rect.bottom - 20) box.scrollTop += caret.bottom - rect.bottom + 24;
          else if (caret.top < rect.top + 12) box.scrollTop -= rect.top + 16 - caret.top;
        } catch { /* selection may be changing */ }
      });
    };
    editor.on("selectionUpdate", reveal);
    editor.on("transaction", reveal);
    editor.on("focus", reveal);
    window.visualViewport?.addEventListener("resize", reveal);
    window.addEventListener("resize", reveal);
    return () => {
      cancelAnimationFrame(frame);
      editor.off("selectionUpdate", reveal);
      editor.off("transaction", reveal);
      editor.off("focus", reveal);
      window.visualViewport?.removeEventListener("resize", reveal);
      window.removeEventListener("resize", reveal);
    };
  }, [editor]);

  if (!editor) return <div className="min-h-40" />;

  const e: Editor = editor;
  const toggle = (p: PanelId) => setPanel((cur) => (cur === p ? null : p));
  const textStyle = e.getAttributes("textStyle") as { fontSize?: string; fontFamily?: string };
  const curSize = parseInt(textStyle.fontSize ?? "16", 10) || 16;
  const inImage = e.isActive("image");
  const inTable = e.isActive("table");

  const addImage = async (src: string | null) => {
    if (!src) return;
    e.chain().focus().insertContent([{ type: "image", attrs: { src } }, { type: "paragraph" }]).run();
  };
  const pick = async (s: "camera" | "gallery") => {
    const src = await pickImage(s);
    if (!src) return;
    await addImage(src);
    setPanel(null);
  };

  const openLinkPanel = () => {
    setLinkUrl((e.getAttributes("link").href as string | undefined) ?? "");
    toggle("link");
  };
  const applyLink = () => {
    const url = normalizeUrl(linkUrl);
    if (!url) {
      e.chain().focus().extendMarkRange("link").unsetLink().run();
    } else if (e.state.selection.empty && !e.isActive("link")) {
      e.chain().focus().insertContent({ type: "text", text: url, marks: [{ type: "link", attrs: { href: url } }] }).run();
    } else {
      e.chain().focus().extendMarkRange("link").setLink({ href: url }).run();
    }
    setPanel(null);
  };

  const curDir = (e.getAttributes("paragraph").dir ?? e.getAttributes("heading").dir ?? dir) as string;

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div ref={scrollRef} className="rte-scroll min-h-0 flex-1 overflow-y-auto px-1 pt-1" onClick={() => !e.isFocused && e.commands.focus()}>
        <EditorContent editor={editor} />
      </div>

      {/* contextual bars */}
      {inImage && (
        <div className="bg-surface border-line flex items-center gap-1.5 border-t px-3 py-2">
          <span className="text-muted text-xs font-bold">اندازه تصویر</span>
          {["30%", "50%", "75%", "100%"].map((w) => (
            <button
              key={w}
              className={cn("chip", e.getAttributes("image").width === w && "active")}
              onMouseDown={(ev) => ev.preventDefault()}
              onClick={() => e.chain().focus().updateAttributes("image", { width: w }).run()}
            >
              {w.replace("%", "٪")}
            </button>
          ))}
          <div className="flex-1" />
          <Btn icon="trash" onClick={() => e.chain().focus().deleteSelection().run()} />
        </div>
      )}

      {/* panels */}
      {panel && (
        <div className="editor-panel bg-surface border-line pop-in shrink-0 overflow-y-auto border-t px-3 pt-3 pb-1">
          {panel === "text" && (
            <>
              <PanelRow title="فونت">
                {FONTS.map((f) => (
                  <button
                    key={f.v}
                    className={cn("chip", textStyle.fontFamily === f.v && "active")}
                    style={{ fontFamily: f.v }}
                    onMouseDown={(ev) => ev.preventDefault()}
                    onClick={() => e.chain().focus().setFontFamily(f.v).run()}
                  >
                    {f.label}
                  </button>
                ))}
                <button className="chip" onMouseDown={(ev) => ev.preventDefault()} onClick={() => e.chain().focus().unsetFontFamily().run()}>
                  پیش‌فرض
                </button>
              </PanelRow>
              <PanelRow title="اندازه متن">
                <Btn icon="minus" onClick={() => e.chain().focus().setFontSize(`${Math.max(8, curSize - 2)}px`).run()} />
                <div className="bg-surface2 w-14 shrink-0 rounded-xl py-2 text-center text-sm font-extrabold">{curSize}</div>
                <Btn icon="plus" onClick={() => e.chain().focus().setFontSize(`${Math.min(96, curSize + 2)}px`).run()} />
                {SIZES.map((s) => (
                  <button
                    key={s}
                    className={cn("chip", curSize === s && "active")}
                    onMouseDown={(ev) => ev.preventDefault()}
                    onClick={() => e.chain().focus().setFontSize(`${s}px`).run()}
                  >
                    {s}
                  </button>
                ))}
                <button className="chip" onMouseDown={(ev) => ev.preventDefault()} onClick={() => e.chain().focus().unsetFontSize().run()}>
                  بازنشانی
                </button>
              </PanelRow>
              <PanelRow title="رنگ متن">
                {TEXT_COLORS.map((c) => (
                  <button
                    key={c}
                    onMouseDown={(ev) => ev.preventDefault()}
                    onClick={() => e.chain().focus().setColor(c).run()}
                    className="h-8 w-8 shrink-0 rounded-full border-2 border-white/30"
                    style={{ background: c }}
                  />
                ))}
                <button className="chip" onMouseDown={(ev) => ev.preventDefault()} onClick={() => e.chain().focus().unsetColor().run()}>
                  پیش‌فرض
                </button>
              </PanelRow>
              <PanelRow title="هایلایت">
                {HL_COLORS.map((c) => (
                  <button
                    key={c}
                    onMouseDown={(ev) => ev.preventDefault()}
                    onClick={() => e.chain().focus().toggleHighlight({ color: c }).run()}
                    className="h-8 w-8 shrink-0 rounded-lg border-2 border-white/30"
                    style={{ background: c }}
                  />
                ))}
                <button className="chip" onMouseDown={(ev) => ev.preventDefault()} onClick={() => e.chain().focus().unsetHighlight().run()}>
                  حذف
                </button>
              </PanelRow>
              <PanelRow>
                <Btn label="x²" active={e.isActive("superscript")} onClick={() => e.chain().focus().toggleSuperscript().run()} />
                <Btn label="x₂" active={e.isActive("subscript")} onClick={() => e.chain().focus().toggleSubscript().run()} />
                <Btn
                  label="پاک کردن استایل"
                  wide
                  onClick={() => e.chain().focus().unsetAllMarks().clearNodes().run()}
                />
              </PanelRow>
            </>
          )}

          {panel === "para" && (
            <>
              <PanelRow title="سبک پاراگراف">
                <button className={cn("chip", e.isActive("paragraph") && "active")} onMouseDown={(ev) => ev.preventDefault()} onClick={() => e.chain().focus().setParagraph().run()}>
                  متن عادی
                </button>
                {([1, 2, 3] as const).map((l) => (
                  <button
                    key={l}
                    className={cn("chip", e.isActive("heading", { level: l }) && "active")}
                    onMouseDown={(ev) => ev.preventDefault()}
                    onClick={() => e.chain().focus().toggleHeading({ level: l }).run()}
                  >
                    عنوان {l === 1 ? "۱" : l === 2 ? "۲" : "۳"}
                  </button>
                ))}
              </PanelRow>
              <PanelRow title="چینش">
                <Btn icon="alignRight" active={e.isActive({ textAlign: "right" })} onClick={() => e.chain().focus().setTextAlign("right").run()} />
                <Btn icon="alignCenter" active={e.isActive({ textAlign: "center" })} onClick={() => e.chain().focus().setTextAlign("center").run()} />
                <Btn icon="alignLeft" active={e.isActive({ textAlign: "left" })} onClick={() => e.chain().focus().setTextAlign("left").run()} />
                <Btn icon="justify" active={e.isActive({ textAlign: "justify" })} onClick={() => e.chain().focus().setTextAlign("justify").run()} />
              </PanelRow>
              <PanelRow title="جهت متن (Direction)">
                <Btn label="راست‌به‌چپ" wide active={curDir === "rtl"} onClick={() => e.chain().focus().setDirection("rtl").setTextAlign("right").run()} />
                <Btn label="LTR چپ‌به‌راست" wide active={curDir === "ltr"} onClick={() => e.chain().focus().setDirection("ltr").setTextAlign("left").run()} />
              </PanelRow>
              <PanelRow title="لیست و ساختار">
                <Btn icon="indent" onClick={() => (e.isActive("taskItem") ? e.chain().focus().sinkListItem("taskItem").run() : e.chain().focus().sinkListItem("listItem").run())} />
                <Btn icon="outdent" onClick={() => (e.isActive("taskItem") ? e.chain().focus().liftListItem("taskItem").run() : e.chain().focus().liftListItem("listItem").run())} />
                <Btn icon="minus" label="خط جداکننده" wide onClick={() => e.chain().focus().setHorizontalRule().run()} />
              </PanelRow>
            </>
          )}

          {panel === "insert" && (
            <PanelRow>
              <Btn icon="camera" label="دوربین" wide onClick={() => pick("camera")} />
              <Btn icon="image" label="گالری" wide onClick={() => pick("gallery")} />
              <Btn
                icon="pen"
                label="امضا / نقاشی"
                wide
                onClick={() => {
                  setPanel(null);
                  setDrawOpen(true);
                }}
              />
              <Btn
                icon="table"
                label="جدول"
                wide
                onClick={() => {
                  e.chain().focus().insertTable({ rows: 3, cols: 3, withHeaderRow: true }).run();
                  setPanel("table");
                }}
              />
              <Btn icon="minus" label="جداکننده" wide onClick={() => e.chain().focus().setHorizontalRule().run()} />
            </PanelRow>
          )}

          {panel === "code" && (
            <>
              <PanelRow title="زبان برنامه‌نویسی (رنگ‌بندی کد)">
                {LANGS.map((l) => (
                  <button
                    key={l}
                    className={cn("chip", e.getAttributes("codeBlock").language === l && "active")}
                    onMouseDown={(ev) => ev.preventDefault()}
                    onClick={() => e.chain().focus().updateAttributes("codeBlock", { language: l }).run()}
                  >
                    {l}
                  </button>
                ))}
              </PanelRow>
            </>
          )}

          {panel === "link" && (
            <div className="mb-2.5 space-y-2">
              <input
                className="input"
                dir="ltr"
                placeholder="https://example.com"
                value={linkUrl}
                onChange={(ev) => setLinkUrl(ev.target.value)}
                inputMode="url"
                autoFocus
              />
              <div className="flex gap-2">
                <button className="btn btn-primary flex-1" onClick={applyLink}>
                  {e.isActive("link") ? "به‌روزرسانی لینک" : "افزودن لینک"}
                </button>
                {e.isActive("link") && (
                  <>
                    <button className="btn" onClick={() => openExternal(String(e.getAttributes("link").href))}>
                      باز کردن
                    </button>
                    <button
                      className="btn btn-danger"
                      onClick={() => {
                        e.chain().focus().extendMarkRange("link").unsetLink().run();
                        setPanel(null);
                      }}
                    >
                      حذف
                    </button>
                  </>
                )}
              </div>
              <p className="text-muted text-xs">اپ آفلاین است؛ لینک‌ها فقط در مرورگر دستگاه باز می‌شوند.</p>
            </div>
          )}

          {panel === "table" && (
            <PanelRow title="ویرایش جدول">
              <Btn label="+ ستون" wide onClick={() => e.chain().focus().addColumnAfter().run()} />
              <Btn label="+ ردیف" wide onClick={() => e.chain().focus().addRowAfter().run()} />
              <Btn label="− ستون" wide onClick={() => e.chain().focus().deleteColumn().run()} />
              <Btn label="− ردیف" wide onClick={() => e.chain().focus().deleteRow().run()} />
              <Btn label="ردیف عنوان" wide onClick={() => e.chain().focus().toggleHeaderRow().run()} />
              <Btn
                icon="trash"
                label="حذف جدول"
                wide
                onClick={() => {
                  e.chain().focus().deleteTable().run();
                  setPanel(null);
                }}
              />
            </PanelRow>
          )}
        </div>
      )}

      {/* main toolbar */}
      <div
        className={cn(
          "bg-bg2 border-line no-scrollbar flex items-center gap-1.5 overflow-x-auto border-t px-2.5 py-2",
          toolbarOffset && "pb-3"
        )}
        dir="rtl"
        onPointerDown={(ev) => { if ((ev.target as HTMLElement).closest("button")) ev.preventDefault(); }}
      >
        <Btn icon="undo" disabled={!e.can().undo()} onClick={() => e.chain().focus().undo().run()} />
        <Btn icon="redo" disabled={!e.can().redo()} onClick={() => e.chain().focus().redo().run()} />
        <Sep />
        <Btn icon="bold" active={e.isActive("bold")} onClick={() => e.chain().focus().toggleBold().run()} />
        <Btn icon="italic" active={e.isActive("italic")} onClick={() => e.chain().focus().toggleItalic().run()} />
        <Btn icon="underline" active={e.isActive("underline")} onClick={() => e.chain().focus().toggleUnderline().run()} />
        <Btn icon="strike" active={e.isActive("strike")} onClick={() => e.chain().focus().toggleStrike().run()} />
        <Btn icon="type" label="" active={panel === "text"} onClick={() => toggle("text")} />
        <Btn icon="heading" active={panel === "para" || e.isActive("heading")} onClick={() => toggle("para")} />
        <Sep />
        <Btn icon="listCheck" active={e.isActive("taskList")} onClick={() => e.chain().focus().toggleTaskList().run()} />
        <Btn icon="list" active={e.isActive("bulletList")} onClick={() => e.chain().focus().toggleBulletList().run()} />
        <Btn icon="listOrdered" active={e.isActive("orderedList")} onClick={() => e.chain().focus().toggleOrderedList().run()} />
        <Btn icon="quote" active={e.isActive("blockquote")} onClick={() => e.chain().focus().toggleBlockquote().run()} />
        <Sep />
        <Btn icon="code" active={e.isActive("code")} onClick={() => e.chain().focus().toggleCode().run()} />
        <Btn
          label="{ }"
          active={e.isActive("codeBlock") || panel === "code"}
          onClick={() => {
            if (!e.isActive("codeBlock")) e.chain().focus().toggleCodeBlock().run();
            toggle("code");
          }}
        />
        <Btn icon="link" active={e.isActive("link") || panel === "link"} onClick={openLinkPanel} />
        <Sep />
        <Btn
          icon="image"
          active={panel === "insert"}
          onClick={() => toggle("insert")}
        />
        <Btn icon="pen" onClick={() => setDrawOpen(true)} />
        {inTable && <Btn icon="table" active={panel === "table"} onClick={() => toggle("table")} />}
      </div>

      <DrawingPad
        open={drawOpen}
        onClose={() => setDrawOpen(false)}
        onDone={(url) => {
          setDrawOpen(false);
          void addImage(url);
          toast("نقاشی در یادداشت درج شد");
        }}
      />
    </div>
  );
}
