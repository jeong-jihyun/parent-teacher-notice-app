"use client";

/** 알림장 본문 에디터(위지윅). 사진은 본문이 아니라 '사진 첨부'로만 넣는다(사진 동의 확인 때문). */
import { useEditor, EditorContent, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import Highlight from "@tiptap/extension-highlight";
import { Placeholder } from "@tiptap/extensions";
import { useState } from "react";
import { HIGHLIGHTS, TEXT_COLORS } from "@/lib/rich-text";
import s from "./editor.module.css";

type Props = { placeholder?: string; onChange: (html: string, text: string) => void; maxChars: number; length: number };

const COLOR_NAME: Record<string, string> = {
  "#22304a": "기본(남색)", "#12868a": "청록", "#d64c55": "빨강", "#e08a00": "주황", "#2f6fd6": "파랑", "#8a4fd0": "보라",
};
const HL_NAME: Record<string, string> = { "#fff3b0": "노랑", "#d9f4f3": "민트", "#fde2e7": "분홍", "#e6f0ff": "하늘" };

function Btn({ on, label, onClick, children, disabled }: { on?: boolean; label: string; onClick: () => void; children: React.ReactNode; disabled?: boolean }) {
  return (
    <button type="button" className={s.btn} aria-pressed={on} aria-label={label} title={label} disabled={disabled} onMouseDown={(e) => e.preventDefault()} onClick={onClick}>
      {children}
    </button>
  );
}

function Toolbar({ editor }: { editor: Editor }) {
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), strike: e.isActive("strike"),
      h2: e.isActive("heading", { level: 2 }), bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"), link: e.isActive("link"), color: (e.getAttributes("textStyle").color as string | undefined) ?? null,
      undo: e.can().undo(), redo: e.can().redo(),
    }),
  });
  const [panel, setPanel] = useState<null | "color" | "link">(null);
  const [url, setUrl] = useState("");
  const c = editor.chain().focus();

  function applyLink() {
    const v = url.trim();
    if (!v) c.extendMarkRange("link").unsetLink().run();
    else c.extendMarkRange("link").setLink({ href: /^(https?:|mailto:|tel:)/i.test(v) ? v : `https://${v}` }).run();
    setPanel(null);
    setUrl("");
  }

  return (
    <div className={s.toolbarWrap}>
      <div className={s.toolbar} role="toolbar" aria-label="글자 꾸미기">
        <Btn label="굵게" on={st.bold} onClick={() => c.toggleBold().run()}><b>B</b></Btn>
        <Btn label="기울임" on={st.italic} onClick={() => c.toggleItalic().run()}><i style={{ fontFamily: "serif" }}>I</i></Btn>
        <Btn label="밑줄" on={st.underline} onClick={() => c.toggleUnderline().run()}><u>U</u></Btn>
        <Btn label="취소선" on={st.strike} onClick={() => c.toggleStrike().run()}><s>S</s></Btn>
        <span className={s.sep} />
        <Btn label="글자 색·형광펜" on={panel === "color"} onClick={() => setPanel(panel === "color" ? null : "color")}>
          <span className={s.colorA} style={{ borderColor: st.color ?? "var(--navy)" }}>A</span>
        </Btn>
        <Btn label="소제목" on={st.h2} onClick={() => c.toggleHeading({ level: 2 }).run()}>제목</Btn>
        <span className={s.sep} />
        <Btn label="글머리 목록" on={st.bullet} onClick={() => c.toggleBulletList().run()}>•≡</Btn>
        <Btn label="번호 목록" on={st.ordered} onClick={() => c.toggleOrderedList().run()}>1.</Btn>
        <Btn label="인용" on={st.quote} onClick={() => c.toggleBlockquote().run()}>❝</Btn>
        <Btn
          label="링크"
          on={st.link || panel === "link"}
          onClick={() => {
            setUrl((editor.getAttributes("link").href as string | undefined) ?? "");
            setPanel(panel === "link" ? null : "link");
          }}
        >
          🔗
        </Btn>
        <span className={s.sep} />
        <Btn label="되돌리기" disabled={!st.undo} onClick={() => c.undo().run()}>↶</Btn>
        <Btn label="다시 하기" disabled={!st.redo} onClick={() => c.redo().run()}>↷</Btn>
      </div>
      {panel === "color" && (
        <div className={s.panel}>
          <span className={s.panelLabel}>글자 색</span>
          {TEXT_COLORS.map((col) => (
            <button key={col} type="button" className={s.swatch} style={{ background: col }} aria-label={COLOR_NAME[col]} title={COLOR_NAME[col]} aria-pressed={st.color === col}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => (col === TEXT_COLORS[0] ? c.unsetColor().run() : c.setColor(col).run())} />
          ))}
          <span className={s.panelLabel}>형광펜</span>
          {HIGHLIGHTS.map((col) => (
            <button key={col} type="button" className={s.swatch} style={{ background: col }} aria-label={`형광펜 ${HL_NAME[col]}`} title={`형광펜 ${HL_NAME[col]}`}
              onMouseDown={(e) => e.preventDefault()} onClick={() => c.toggleHighlight({ color: col }).run()} />
          ))}
          <button type="button" className={s.clear} onMouseDown={(e) => e.preventDefault()} onClick={() => c.unsetHighlight().unsetColor().run()}>지우기</button>
        </div>
      )}
      {panel === "link" && (
        <div className={s.panel}>
          <input
            className={s.linkInput}
            value={url}
            onChange={(e) => setUrl(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyLink();
              }
            }}
            placeholder="https://"
            aria-label="링크 주소"
            autoFocus
          />
          <button type="button" className={s.apply} onClick={applyLink}>{url.trim() ? "넣기" : "링크 빼기"}</button>
        </div>
      )}
    </div>
  );
}

export function RichEditor({ placeholder, onChange, maxChars, length }: Props) {
  const editor = useEditor({
    immediatelyRender: false,
    extensions: [
      StarterKit.configure({ heading: { levels: [2] }, code: false, codeBlock: false, link: { openOnClick: false, autolink: true, defaultProtocol: "https" } }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
    ],
    editorProps: { attributes: { class: s.content, "aria-label": "내용", "aria-multiline": "true", role: "textbox" } },
    onUpdate: ({ editor: e }) => onChange(e.getHTML(), e.getText({ blockSeparator: "\n" })),
  });

  return (
    <div className={s.box} data-over={length > maxChars || undefined}>
      {editor ? <Toolbar editor={editor} /> : <div className={s.toolbar} />}
      <EditorContent editor={editor} className={s.area} />
    </div>
  );
}
