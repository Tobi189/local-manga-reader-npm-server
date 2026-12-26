import { useRef, useEffect, useState, type ReactNode } from "react";
import { X, Copy, Check, BookOpen, ArrowDown } from "lucide-react";
import { notify, type Preferences } from "./api";
import type { Info } from "../shared";
export function Dialog({
  title,
  close,
  children,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <div className="panel">
        <div className="row">
          <h2>{title}</h2>
          <button className="icon" aria-label="Close" onClick={close}>
            <X />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  );
}
export function Brand() {
  return (
    <a className="brand" href="#library">
      <img src="/mark.svg" alt="" />
      Koma
    </a>
  );
}
export function Status({ error }: { error?: string }) {
  return (
    <div className="empty" role="status">
      {error || "Loading…"}
      {error && <button onClick={() => location.reload()}>Try again</button>}
    </div>
  );
}
export function Sort({ settings: s, change }: Preferences) {
  return (
    <select
      aria-label="Sort library"
      value={s.librarySort}
      onChange={(e) =>
        change({ librarySort: e.target.value === "name" ? "name" : "recent" })
      }
    >
      <option value="name">Name A–Z</option>
      <option value="recent">Last read</option>
    </select>
  );
}
export function Gap({ settings: s, change }: Preferences) {
  return (
    <label className="row">
      Page spacing
      <input
        type="range"
        min="0"
        max="10"
        value={s.verticalPageGap}
        onChange={(e) => change({ verticalPageGap: +e.target.value })}
      />
      <output>{s.verticalPageGap} px</output>
    </label>
  );
}
export function Options(p: Preferences & { reader?: boolean }) {
  const { settings: s, change } = p;
  return (
    <div className="options">
      {!p.reader && (
        <label className="row">
          Library order
          <Sort {...p} />
        </label>
      )}
      <h3>Reading</h3>
      <div className="switch">
        {(["vertical", "horizontal"] as const).map((mode) => (
          <button
            key={mode}
            aria-pressed={s.mode === mode}
            onClick={() => change({ mode })}
          >
            {mode === "vertical" ? (
              <>
                <ArrowDown />
                Vertical
              </>
            ) : (
              <>
                <BookOpen />
                RTL spreads
              </>
            )}
          </button>
        ))}
      </div>
      {(!p.reader || s.mode === "vertical") && <Gap {...p} />}
      {(!p.reader || s.mode === "horizontal") && (
        <>
          <h3>Spread downloads</h3>
          <label className="row">
            Image format
            <select
              value={s.downloadFormat}
              onChange={(e) =>
                change({
                  downloadFormat: e.target.value === "png" ? "png" : "jpg",
                })
              }
            >
              <option value="png">PNG</option>
              <option value="jpg">JPG</option>
            </select>
          </label>
          {s.downloadFormat === "jpg" && (
            <label className="row">
              JPG quality
              <input
                type="range"
                min="10"
                max="100"
                value={Math.round(s.jpgQuality * 100)}
                onChange={(e) => change({ jpgQuality: +e.target.value / 100 })}
              />
              <output>{Math.round(s.jpgQuality * 100)}%</output>
            </label>
          )}
          <label className="row">
            <span>Individual page downloads</span>
            <input
              type="checkbox"
              checked={s.showDownloadSides}
              onChange={(e) => change({ showDownloadSides: e.target.checked })}
            />
          </label>
        </>
      )}
      {p.reader && (
        <p>
          Shift + ← / → changes chapters. In spreads, use ← to advance and → to
          go back.
        </p>
      )}
    </div>
  );
}
export function Network({ info }: { info: Info }) {
  const [done, set] = useState("");
  return (
    <div>
      <h3>{info.share ? "Sharing enabled" : "Local only"}</h3>
      {info.share ? (
        <>
          <p>
            Open a link on another device on the same trusted network. All
            devices share your settings and history.
          </p>
          {!info.urls.length && (
            <p>
              No private IPv4 address detected. Check your network connection.
            </p>
          )}
          {info.urls.map((u) => (
            <div className="row" key={u}>
              <input
                readOnly
                value={u}
                aria-label="Network URL"
                onFocus={(e) => e.target.select()}
              />
              <button
                aria-label="Copy URL"
                onClick={async (e) => {
                  const input = e.currentTarget
                    .previousElementSibling as HTMLInputElement;
                  input.select();
                  try {
                    if (navigator.clipboard)
                      await navigator.clipboard.writeText(u);
                    else if (!document.execCommand("copy")) throw Error();
                    set(u);
                  } catch {
                    notify("Select and copy the URL manually.");
                  }
                }}
              >
                {done === u ? <Check /> : <Copy />}
              </button>
            </div>
          ))}
        </>
      ) : (
        <>
          <p>
            Only this computer can open Koma. To share on a trusted network,
            restart with
          </p>
          <code>npm start -- --share</code>
        </>
      )}
      <p>
        {info.protected ? "Password required" : "No password set"} · HTTP
        connection
      </p>
    </div>
  );
}
