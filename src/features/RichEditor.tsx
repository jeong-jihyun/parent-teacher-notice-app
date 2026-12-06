"use client";

/** 알림장 본문 에디터(위지윅). 사진은 본문이 아니라 '사진 첨부'로만 넣는다(사진 동의 확인 때문). */
import { useEditor, EditorContent, useEditorState, type Editor } from "@tiptap/react";
import StarterKit from "@tiptap/starter-kit";
import { Color, TextStyle } from "@tiptap/extension-text-style";
import Highlight from "@tiptap/extension-highlight";
import { Placeholder } from "@tiptap/extensions";
import Image from "@tiptap/extension-image";
import Youtube from "@tiptap/extension-youtube";
import { useEffect, useRef, useState } from "react";
import { HIGHLIGHTS, TEXT_COLORS, youtubeId } from "@/lib/rich-text";
import s from "./editor.module.css";

type Added = { id: string; url: string };
type Props = {
  placeholder?: string;
  /** 고칠 때 처음 내용 */
  initialHtml?: string;
  onChange: (html: string, text: string) => void;
  /** 사진 파일을 받아 첨부 목록에 넣고(동의 확인·EXIF 제거는 올릴 때 서버에서) 화면용 주소를 돌려준다 */
  onImages: (files: File[]) => Promise<Added[]>;
  maxChars: number;
  length: number;
  /** false면 사진 넣기를 숨긴다(가정통신문 등 사진 동의 확인이 없는 곳) */
  allowImages?: boolean;
};

/** 본문 사진: 앱이 관리하는 사진(data-photo)만 받는다. 다른 사이트 사진 주소는 붙여넣어도 들어가지 않는다. */
const PhotoImage = Image.extend({
  addAttributes() {
    return { ...this.parent?.(), "data-photo": { default: null } };
  },
  parseHTML() {
    return [{ tag: "img[data-photo]" }];
  },
}).configure({ inline: false, allowBase64: false, HTMLAttributes: { class: "notice-photo" } });

const imageFiles = (list: FileList | null | undefined) => Array.from(list ?? []).filter((f) => f.type.startsWith("image/"));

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

function insertImages(editor: Editor, added: Added[]) {
  if (!added.length) return;
  editor.chain().focus().insertContent(added.flatMap((a) => [{ type: "image", attrs: { src: a.url, alt: "", "data-photo": a.id } }, { type: "paragraph" }])).run();
}

function Toolbar({ editor, onImages, allowImages = true }: { editor: Editor; onImages: Props["onImages"]; allowImages?: boolean }) {
  const fileRef = useRef<HTMLInputElement>(null);
  const st = useEditorState({
    editor,
    selector: ({ editor: e }) => ({
      bold: e.isActive("bold"), italic: e.isActive("italic"), underline: e.isActive("underline"), strike: e.isActive("strike"),
      h2: e.isActive("heading", { level: 2 }), bullet: e.isActive("bulletList"), ordered: e.isActive("orderedList"),
      quote: e.isActive("blockquote"), link: e.isActive("link"), color: (e.getAttributes("textStyle").color as string | undefined) ?? null,
      undo: e.can().undo(), redo: e.can().redo(),
    }),
  });
  const [panel, setPanel] = useState<null | "color" | "link" | "youtube">(null);
  const [yt, setYt] = useState("");
  const [ytErr, setYtErr] = useState<string | null>(null);
  function applyYoutube() {
    const id = youtubeId(yt);
    if (!id) {
      setYtErr("유튜브 영상 주소를 붙여 넣어 주세요 (예: https://youtu.be/…)");
      return;
    }
    c().setYoutubeVideo({ src: `https://www.youtube-nocookie.com/embed/${id}` }).createParagraphNear().run();
    setPanel(null);
    setYt("");
    setYtErr(null);
  }
  const [url, setUrl] = useState("");
  // 주의: chain().focus()는 만드는 순간 커서를 에디터로 옮긴다. 그러니 버튼을 누를 때만 만든다.
  const c = () => editor.chain().focus();

  function applyLink() {
    const v = url.trim();
    if (!v) c().extendMarkRange("link").unsetLink().run();
    else c().extendMarkRange("link").setLink({ href: /^(https?:|mailto:|tel:)/i.test(v) ? v : `https://${v}` }).run();
    setPanel(null);
    setUrl("");
  }

  return (
    <div className={s.toolbarWrap}>
      <div className={s.toolbar} role="toolbar" aria-label="글자 꾸미기">
        <Btn label="굵게" on={st.bold} onClick={() => c().toggleBold().run()}><b>B</b></Btn>
        <Btn label="기울임" on={st.italic} onClick={() => c().toggleItalic().run()}><i style={{ fontFamily: "serif" }}>I</i></Btn>
        <Btn label="밑줄" on={st.underline} onClick={() => c().toggleUnderline().run()}><u>U</u></Btn>
        <Btn label="취소선" on={st.strike} onClick={() => c().toggleStrike().run()}><s>S</s></Btn>
        <span className={s.sep} />
        <Btn label="글자 색·형광펜" on={panel === "color"} onClick={() => setPanel(panel === "color" ? null : "color")}>
          <span className={s.colorA} style={{ borderColor: st.color ?? "var(--navy)" }}>A</span>
        </Btn>
        <Btn label="소제목" on={st.h2} onClick={() => c().toggleHeading({ level: 2 }).run()}>제목</Btn>
        <span className={s.sep} />
        <Btn label="글머리 목록" on={st.bullet} onClick={() => c().toggleBulletList().run()}>•≡</Btn>
        <Btn label="번호 목록" on={st.ordered} onClick={() => c().toggleOrderedList().run()}>1.</Btn>
        <Btn label="인용" on={st.quote} onClick={() => c().toggleBlockquote().run()}>❝</Btn>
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
        {allowImages && <Btn label="사진 넣기" onClick={() => fileRef.current?.click()}>📷</Btn>}
        <Btn label="유튜브 영상 넣기" on={panel === "youtube"} onClick={() => setPanel(panel === "youtube" ? null : "youtube")}>
          <span className={s.ytIcon}>▶</span>
        </Btn>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={async (e) => {
            const files = imageFiles(e.target.files);
            e.target.value = "";
            insertImages(editor, await onImages(files));
          }}
        />
        <span className={s.sep} />
        <Btn label="되돌리기" disabled={!st.undo} onClick={() => c().undo().run()}>↶</Btn>
        <Btn label="다시 하기" disabled={!st.redo} onClick={() => c().redo().run()}>↷</Btn>
      </div>
      {panel === "color" && (
        <div className={s.panel}>
          <span className={s.panelLabel}>글자 색</span>
          {TEXT_COLORS.map((col) => (
            <button key={col} type="button" className={s.swatch} style={{ background: col }} aria-label={COLOR_NAME[col]} title={COLOR_NAME[col]} aria-pressed={st.color === col}
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => (col === TEXT_COLORS[0] ? c().unsetColor().run() : c().setColor(col).run())} />
          ))}
          <span className={s.panelLabel}>형광펜</span>
          {HIGHLIGHTS.map((col) => (
            <button key={col} type="button" className={s.swatch} style={{ background: col }} aria-label={`형광펜 ${HL_NAME[col]}`} title={`형광펜 ${HL_NAME[col]}`}
              onMouseDown={(e) => e.preventDefault()} onClick={() => c().toggleHighlight({ color: col }).run()} />
          ))}
          <button type="button" className={s.clear} onMouseDown={(e) => e.preventDefault()} onClick={() => c().unsetHighlight().unsetColor().run()}>지우기</button>
        </div>
      )}
      {panel === "youtube" && (
        <div className={s.panel}>
          <input
            className={s.linkInput}
            value={yt}
            onChange={(e) => setYt(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                applyYoutube();
              }
            }}
            placeholder="유튜브 주소 붙여 넣기 (https://youtu.be/…)"
            aria-label="유튜브 주소"
            inputMode="url"
            autoFocus
          />
          <button type="button" className={s.apply} onClick={applyYoutube}>넣기</button>
          {ytErr && <p className={s.panelErr}>{ytErr}</p>}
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

export function RichEditor({ placeholder, initialHtml, onChange, onImages, maxChars, length, allowImages = true }: Props) {
  // 화면이 다시 그려질 때마다 에디터가 새로 만들어지면(제목 칸에서 글자를 칠 때마다) 커서를 빼앗긴다.
  // 그래서 설정은 처음 한 번만 만들고, 바뀌는 함수는 ref로 넘긴다.
  const imagesRef = useRef(allowImages ? onImages : async () => []);
  const changeRef = useRef(onChange);
  const editorRef = useRef<Editor | null>(null);
  const [options] = useState(() => ({
    immediatelyRender: false,
    content: initialHtml ?? "",
    onCreate: ({ editor: e }: { editor: Editor }) => {
      if (initialHtml) changeRef.current(e.getHTML(), e.getText({ blockSeparator: "\n" }));
    },
    onUpdate: ({ editor: e }: { editor: Editor }) => changeRef.current(e.getHTML(), e.getText({ blockSeparator: "\n" })),
    extensions: [
      StarterKit.configure({ heading: { levels: [2] }, code: false, codeBlock: false, link: { openOnClick: false, autolink: true, defaultProtocol: "https" } }),
      TextStyle,
      Color,
      Highlight.configure({ multicolor: true }),
      Placeholder.configure({ placeholder: placeholder ?? "" }),
      PhotoImage,
      Youtube.configure({ nocookie: true, controls: true, modestBranding: true, HTMLAttributes: { class: "notice-yt-edit" } }),
    ],
    editorProps: {
      // 사진 붙여넣기·끌어다 놓기 → 첨부 목록에 넣고 본문에 표시
      handlePaste: (_view: unknown, event: ClipboardEvent) => {
        const files = imageFiles(event.clipboardData?.files);
        if (!files.length) return false;
        event.preventDefault();
        void imagesRef.current(files).then((a) => editorRef.current && insertImages(editorRef.current, a));
        return true;
      },
      handleDrop: (_view: unknown, event: DragEvent) => {
        const files = imageFiles(event.dataTransfer?.files);
        if (!files.length) return false;
        event.preventDefault();
        void imagesRef.current(files).then((a) => editorRef.current && insertImages(editorRef.current, a));
        return true;
      },
      attributes: { class: s.content, "aria-label": "내용", "aria-multiline": "true", role: "textbox" },
    },
  }));
  const editor = useEditor(options, []);
  useEffect(() => {
    imagesRef.current = allowImages ? onImages : async () => [];
    changeRef.current = onChange;
    editorRef.current = editor;
  }, [onImages, onChange, editor, allowImages]);

  return (
    <div className={s.box} data-over={length > maxChars || undefined}>
      {editor ? <Toolbar editor={editor} onImages={onImages} allowImages={allowImages} /> : <div className={s.toolbar} />}
      <EditorContent editor={editor} className={s.area} />
    </div>
  );
}
