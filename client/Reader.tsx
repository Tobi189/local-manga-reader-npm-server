import { useEffect, useState, useRef, useLayoutEffect } from "react";
import {
  LibraryBig,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  SkipBack,
  SkipForward,
  SlidersHorizontal,
  Download,
  BookOpen,
  ArrowDown,
  Maximize,
  Minimize,
  EyeOff,
  Eye,
} from "lucide-react";
import { pair, turn, type Book, type Page } from "../shared";
import { notify, route, save, url, useData, type Preferences } from "./api";
import { Dialog, Options, Status, Gap } from "./ui";
import { download } from "./download";
function Art({
  src,
  page,
  n,
  lazy,
}: {
  src: string;
  page: Page;
  n: number;
  lazy?: boolean;
}) {
  const [failed, set] = useState(false);
  return failed ? (
    <div className="damaged">
      Page {n} unavailable
      <button
        onClick={(e) => {
          e.stopPropagation();
          set(false);
        }}
      >
        Retry
      </button>
    </div>
  ) : (
    <img
      src={src}
      alt={"Page " + n}
      width={page.width}
      height={page.height}
      loading={lazy ? "lazy" : "eager"}
      onError={() => set(true)}
      draggable={false}
    />
  );
}
type Props = Preferences & {
  books: Book[];
  manga: string;
  chapter: string;
  chapters: string[];
};
export function Reader(p: Props) {
  const { chapter, manga, settings: s, chapters } = p;
  const { data, error } = useData<Page[]>(
    url("/api/pages", { manga, chapter }),
  );
  const pages = data || [],
    count = pages.length;
  const idx = chapters.indexOf(chapter),
    horizontal = s.mode === "horizontal";
  const [spread, set] = useState(0),
    [options, show] = useState(false),
    [hidden, hide] = useState(
      () => sessionStorage.getItem("immersive") === "yes",
    ),
    [full, fullscreen] = useState(!!document.fullscreenElement),
    [busy, working] = useState(false);
  const scroll = useRef<HTMLDivElement>(null),
    anchor = useRef(1);
  const [left, right] = pair(count, spread);
  function src(n: number) {
    return pages[n - 1]
      ? url("/img", { manga, chapter, file: pages[n - 1].file })
      : "";
  }
  useLayoutEffect(() => {
    if (!data) return;
    const end = new URLSearchParams(location.hash.slice(1)).has("end");
    if (end) history.replaceState(null, "", route(manga, chapter));
    set(end ? Math.floor(data.length / 2) : 0);
    save({ manga, chapter });
    notify(chapter);
  }, [data]);
  useLayoutEffect(() => {
    if (!data) return;
    if (horizontal) set(Math.floor(anchor.current / 2));
    else if (anchor.current > 1)
      scroll.current?.children[anchor.current - 1]?.scrollIntoView();
  }, [horizontal]);
  function change(patch: Parameters<Preferences["change"]>[0]) {
    if (patch.mode && patch.mode !== s.mode) {
      if (horizontal) anchor.current = right || left || 1;
      else if (scroll.current)
        anchor.current = Math.max(
          1,
          Array.from(scroll.current.children).findIndex(
            (e) => e.getBoundingClientRect().bottom > window.innerHeight * 0.35,
          ) + 1,
        );
    }
    p.change(patch);
  }
  useEffect(() => {
    const sync = () => fullscreen(!!document.fullscreenElement);
    document.addEventListener("fullscreenchange", sync);
    return () => document.removeEventListener("fullscreenchange", sync);
  }, []);
  useEffect(() => {
    if (!horizontal || !count) return;
    const images = [spread - 1, spread + 1]
      .filter((i) => i >= 0 && i <= Math.floor(count / 2))
      .flatMap((i) => pair(count, i))
      .filter(Boolean)
      .map((n) => {
        const img = new Image();
        img.src = src(n);
        return img;
      });
    return () =>
      images.forEach((img) => {
        if (!img.complete) img.removeAttribute("src");
      });
  }, [horizontal, count, spread]);
  function go(step: number, end = false) {
    const dest = chapters[idx + step];
    if (idx < 0 || !dest) {
      notify(step > 0 ? "End of manga" : "First chapter");
      return;
    }
    location.hash = route(manga, dest) + (end ? "&end=1" : "");
  }
  function move(step: number) {
    if (!count) return;
    const next = turn(count, spread, step);
    if (next.chapter) go(next.chapter, next.index === -1);
    else set(next.index);
  }
  useEffect(() => {
    function key(e: KeyboardEvent) {
      if (
        options ||
        e.altKey ||
        e.ctrlKey ||
        e.metaKey ||
        (e.target as Element)?.closest(
          "input,select,textarea,[contenteditable],dialog",
        )
      )
        return;
      if (!["ArrowLeft", "ArrowRight"].includes(e.key)) return;
      const step = e.key === "ArrowLeft" ? 1 : -1;
      if (e.shiftKey) {
        e.preventDefault();
        if (!e.repeat) go(-step);
      } else if (horizontal) {
        e.preventDefault();
        move(step);
      }
    }
    window.addEventListener("keydown", key);
    return () => window.removeEventListener("keydown", key);
  });
  async function exportArt(n?: number) {
    working(true);
    try {
      await download(
        s,
        [manga, chapter, n ? "page-" + n : "spread-" + (spread + 1)].join("__"),
        n ? [src(n)] : [src(left), src(right)],
      );
    } catch {
      notify("Export failed. Check the image or try a smaller spread.");
    } finally {
      working(false);
    }
  }
  const indicator =
    (left && right
      ? "Pages " + right + "–" + left
      : "Page " + (right || left)) +
    " / " +
    count;
  return (
    <div className={"reader" + (hidden ? " hidden" : "")}>
      <header>
        <a href="#library" aria-label="Library" title="Library">
          <LibraryBig />
        </a>
        <a href={route(manga)} aria-label="Manga details" title="Manga details">
          <ArrowLeft />
        </a>
        <select
          aria-label="Manga"
          value={manga}
          onChange={(e) => {
            const b = p.books.find((b) => b.name === e.target.value)!;
            location.hash = route(b.name, b.resume);
          }}
        >
          {p.books.map((b) => (
            <option key={b.name}>{b.name}</option>
          ))}
        </select>
        <div className="chapnav">
          <button
            title="Previous chapter"
            disabled={idx <= 0}
            onClick={() => go(-1)}
          >
            <SkipBack />
          </button>
          <select
            aria-label="Chapter"
            value={chapter}
            onChange={(e) => (location.hash = route(manga, e.target.value))}
          >
            {chapters.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
          <button
            title="Next chapter"
            disabled={idx >= chapters.length - 1}
            onClick={() => go(1)}
          >
            <SkipForward />
          </button>
        </div>
        <button
          title={horizontal ? "Switch to vertical" : "Switch to RTL spreads"}
          onClick={() =>
            change({ mode: horizontal ? "vertical" : "horizontal" })
          }
        >
          {horizontal ? <BookOpen /> : <ArrowDown />}
          <span>{horizontal ? "RTL" : "Vertical"}</span>
        </button>
        <button title="Reader settings" onClick={() => show(true)}>
          <SlidersHorizontal />
        </button>
        {document.fullscreenEnabled && (
          <button
            title="Fullscreen"
            onClick={() =>
              void (
                full
                  ? document.exitFullscreen()
                  : document.documentElement.requestFullscreen()
              ).catch(() => notify("Fullscreen unavailable"))
            }
          >
            {full ? <Minimize /> : <Maximize />}
          </button>
        )}
        <button
          title="Hide controls"
          onClick={() => {
            sessionStorage.setItem("immersive", "yes");
            hide(true);
          }}
        >
          <EyeOff />
        </button>
      </header>
      {hidden && (
        <button
          className="reveal"
          title="Show controls"
          onClick={() => {
            sessionStorage.removeItem("immersive");
            hide(false);
          }}
        >
          <Eye />
        </button>
      )}
      {!data ? (
        <Status error={error} />
      ) : !count ? (
        <div className="empty">
          No pages in this chapter.<a href={route(manga)}>Back to chapters</a>
        </div>
      ) : horizontal ? (
        <>
          <div className="spread">
            {[left, right].map((n, i) => (
              <div className="side" key={i} onClick={() => move(i ? -1 : 1)}>
                {n !== 0 && (
                  <Art key={n} page={pages[n - 1]} n={n} src={src(n)} />
                )}
                <button title={i ? "Previous spread" : "Next spread"}>
                  {i ? <ChevronRight /> : <ChevronLeft />}
                </button>
              </div>
            ))}
          </div>
          <footer>
            <span>
              Spread {spread + 1} / {Math.floor(count / 2) + 1}
            </span>
            <span>{indicator}</span>
            <div className="tools">
              {s.showDownloadSides && !!left && (
                <button
                  disabled={busy}
                  title="Download left page"
                  onClick={() => exportArt(left)}
                >
                  L<Download />
                </button>
              )}
              <button
                title="Download spread"
                disabled={busy}
                onClick={() => exportArt()}
              >
                <Download />
                {busy ? "…" : <span>Spread</span>}
              </button>
              {s.showDownloadSides && !!right && (
                <button
                  disabled={busy}
                  title="Download right page"
                  onClick={() => exportArt(right)}
                >
                  R<Download />
                </button>
              )}
            </div>
          </footer>
        </>
      ) : (
        <>
          <div
            className="scroll"
            ref={scroll}
            style={{ gap: s.verticalPageGap }}
          >
            {pages.map((page, i) => (
              <Art
                key={page.file}
                src={src(i + 1)}
                page={page}
                n={i + 1}
                lazy={i > 1}
              />
            ))}
            <div className="finish">
              {idx < chapters.length - 1 ? (
                <button onClick={() => go(1)}>
                  Next chapter <ChevronRight />
                </button>
              ) : (
                <a href={route(manga)}>End of manga · Back to chapters</a>
              )}
            </div>
          </div>
          <footer>
            <Gap {...p} />
          </footer>
        </>
      )}
      {options && (
        <Dialog title="Reader settings" close={() => show(false)}>
          <Options settings={s} reader change={change} />
        </Dialog>
      )}
    </div>
  );
}
