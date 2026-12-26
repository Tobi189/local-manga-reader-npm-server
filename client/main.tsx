import React, { useEffect, useState } from "react";
import { createRoot } from "react-dom/client";
import { Settings2, Radio, LogOut, LibraryBig } from "lucide-react";
import "@fontsource-variable/dm-sans";
import "@fontsource-variable/space-grotesk";
import "./style.css";
import { type Settings, type Info, type Book } from "../shared";
import { api, save, useData, url } from "./api";
import { Brand, Options, Dialog, Network, Status } from "./ui";
import { Importer, type ImportTask } from "./imports";
import { Library, Details } from "./Library";
import { Reader } from "./Reader";
function Login() {
  const [error, set] = useState("");
  return (
    <div className="empty login">
      <form
        onSubmit={async (e) => {
          e.preventDefault();
          try {
            await api("/login", {
              password: new FormData(e.currentTarget).get("password"),
            });
            location.reload();
          } catch (e) {
            set((e as Error).message);
          }
        }}
      >
        <Brand />
        <h2>Unlock your library</h2>
        <input
          type="password"
          required
          name="password"
          aria-label="Password"
          placeholder="Password"
          autoComplete="current-password"
        />
        <p role="alert">{error}</p>
        <button className="primary">Sign in</button>
      </form>
    </div>
  );
}
function Toast() {
  const [note, set] = useState("");
  useEffect(() => {
    let timer: number;
    function on(e: Event) {
      clearTimeout(timer);
      set((e as CustomEvent).detail);
      timer = window.setTimeout(() => set(""), 2400);
    }
    window.addEventListener("notice", on);
    return () => window.removeEventListener("notice", on);
  }, []);
  return note ? (
    <div role="status" className="toast">
      {note}
    </div>
  ) : null;
}
function App() {
  const [hash, setHash] = useState(location.hash),
    [locked, lock] = useState(false),
    [revision, bump] = useState(0);
  const [dialog, open] = useState<ImportTask | "settings" | "network">();
  const [changed, set] = useState<Partial<Settings>>({});
  const query = new URLSearchParams(hash.slice(1)),
    manga = query.get("manga") || "",
    chapter = query.get("chapter") || "";
  function refresh() {
    bump((x) => x + 1);
  }
  useEffect(() => {
    const navigate = () => {
      setHash(location.hash);
      open(undefined);
      window.scrollTo(0, 0);
      if (!location.hash.includes("chapter=")) refresh();
    };
    window.addEventListener("hashchange", navigate);
    window.addEventListener("locked", () => lock(true));
  }, []);
  const info = useData<Info>("/api/server-info"),
    prefs = useData<{ settings: Settings }>("/api/prefs");
  const books = useData<Book[]>("/api/manga", revision);
  const chapters = useData<string[]>(
    chapter ? url("/api/chapters", { manga }) : "",
    revision,
  );
  if (locked) return <Login />;
  if (!info.data || !prefs.data)
    return <Status error={info.error || prefs.error} />;
  const p = {
    settings: { ...prefs.data.settings, ...changed },
    change: (patch: Partial<Settings>) => {
      set((old) => ({ ...old, ...patch }));
      save({ settings: patch });
    },
  };
  const book = books.data?.find((b) => b.name === manga);
  const close = () => open(undefined);
  if (chapter && book && chapters.data?.includes(chapter))
    return (
      <Reader
        key={JSON.stringify([manga, chapter])}
        {...p}
        manga={manga}
        chapter={chapter}
        books={books.data!}
        chapters={chapters.data}
      />
    );
  return (
    <>
      <nav>
        <div>
          <Brand />
          <a className="navlink" href="#library">
            <LibraryBig />
            Library
          </a>
          <div className="tools">
            <button title="Network sharing" onClick={() => open("network")}>
              <Radio />
              <span>{info.data.share ? "Sharing on" : "Local only"}</span>
            </button>
            <button title="Settings" onClick={() => open("settings")}>
              <Settings2 />
              <span>Settings</span>
            </button>
            {info.data.protected && (
              <a title="Sign out" href="/logout">
                <LogOut />
              </a>
            )}
          </div>
        </div>
      </nav>
      {!books.data ? (
        <Status error={books.error} />
      ) : !manga ? (
        <Library {...p} books={books.data} open={open} refresh={refresh} />
      ) : !book ? (
        <Status error="Manga folder unavailable. Return to Library." />
      ) : chapter ? (
        <Status
          error={
            chapters.error ||
            (chapters.data
              ? "Chapter unavailable. Return to Library."
              : undefined)
          }
        />
      ) : (
        <Details key={manga} book={book} open={open} revision={revision} />
      )}
      {dialog === "settings" ? (
        <Dialog title="Settings" close={close}>
          <Options {...p} />
        </Dialog>
      ) : dialog === "network" ? (
        <Dialog title="Network sharing" close={close}>
          <Network info={info.data} />
        </Dialog>
      ) : (
        dialog && <Importer task={dialog} close={close} refresh={refresh} />
      )}
    </>
  );
}
class Boundary extends React.Component<
  React.PropsWithChildren,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  render() {
    return this.state.failed ? (
      <div className="empty">
        Unable to display this view.<a href="/">Return to library</a>
      </div>
    ) : (
      this.props.children
    );
  }
}
createRoot(document.getElementById("root")!).render(
  <Boundary>
    <App />
    <Toast />
  </Boundary>,
);
