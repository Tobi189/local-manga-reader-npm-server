import { useState, useMemo } from "react";
import {
  ArrowLeft,
  ImagePlus,
  Plus,
  Search,
  ChevronRight,
  BookOpen,
  Play,
  ArrowUpDown,
  RefreshCw,
} from "lucide-react";
import { natural, type Book } from "../shared";
import { route, url, useData, type Preferences } from "./api";
import { Sort, Status } from "./ui";
import { drop, type ImportTask } from "./imports";
type Open = (task: ImportTask) => void;
function Cover({ book, open }: { book: Book; open: Open }) {
  const [failed, set] = useState("");
  const src = book.cover
    ? url("/cover", { manga: book.name, v: book.cover })
    : "";
  function replace(files?: File[]) {
    open({ kind: "cover", book: book.name, files: files?.slice(0, 1) });
  }
  return (
    <div
      className="cover"
      onDragOver={(e) => e.preventDefault()}
      onDrop={(e) => drop(e, replace)}
    >
      <a href={route(book.name)} aria-label={"Open " + book.name}>
        {src && src !== failed ? (
          <img alt="" loading="lazy" src={src} onError={() => set(src)} />
        ) : (
          <div className="spine">
            <BookOpen />
            <strong>{book.name}</strong>
          </div>
        )}
      </a>
      <button
        className="edit"
        title="Change cover"
        aria-label={"Change cover for " + book.name}
        onClick={() => replace()}
      >
        <ImagePlus />
      </button>
    </div>
  );
}
export function Library(
  p: Preferences & { books: Book[]; open: Open; refresh: () => void },
) {
  const [query, set] = useState("");
  const recent = useMemo(
    () =>
      p.books
        .filter((x) => x.resume)
        .sort((a, b) => (b.at || "").localeCompare(a.at || ""))[0],
    [p.books],
  );
  const books = p.books.filter((x) =>
    x.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  if (p.settings.librarySort === "recent")
    books.sort(
      (a, b) =>
        (b.at || "").localeCompare(a.at || "") || natural(a.name, b.name),
    );
  const add = (
    <button className="primary" onClick={() => p.open({ kind: "add" })}>
      <Plus />
      Add manga
    </button>
  );
  return (
    <main>
      <div className="row heading">
        <h1>Library</h1>
        <div className="tools">
          <button
            className="icon"
            aria-label="Rescan library"
            title="Rescan library"
            onClick={p.refresh}
          >
            <RefreshCw />
          </button>
          {add}
        </div>
      </div>
      {recent && !query && (
        <a className="resume" href={route(recent.name, recent.resume)}>
          <span>
            <small>Continue reading</small>
            <strong>{recent.name}</strong>
            <span>{recent.resume}</span>
          </span>
          <i>
            <Play fill="currentColor" />
          </i>
        </a>
      )}
      {p.books.length ? (
        <>
          <div className="row filter">
            <label className="search">
              <Search />
              <input
                type="search"
                aria-label="Search manga"
                placeholder="Search manga"
                value={query}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            <Sort {...p} />
          </div>
          <div className="grid">
            {books.map((b) => (
              <article key={b.name}>
                <Cover book={b} open={p.open} />
                <a className="title" title={b.name} href={route(b.name)}>
                  {b.name}
                </a>
                {b.resume && (
                  <a
                    className="continue"
                    title={"Continue " + b.resume}
                    href={route(b.name, b.resume)}
                  >
                    <Play fill="currentColor" />
                    <span>{b.resume}</span>
                  </a>
                )}
              </article>
            ))}
          </div>
          {!books.length && <div className="empty">No matching manga</div>}
        </>
      ) : (
        <section className="empty welcome">
          <img src="/shelf.svg" alt="" />
          <h2>Your shelf is empty</h2>
          <p>
            Add your first manga here, or place manga folders
            <br className="wide" /> in <code>library/</code> and rescan.
          </p>
          {add}
        </section>
      )}
    </main>
  );
}
export function Details({
  book,
  open,
  revision,
}: {
  book: Book;
  open: Open;
  revision: number;
}) {
  const { data, error } = useData<string[]>(
    url("/api/chapters", { manga: book.name }),
    revision,
  );
  const [reverse, set] = useState(true),
    [q, search] = useState(""),
    [limit, more] = useState(100);
  const chapters =
    data?.filter((c) => c.toLowerCase().includes(q.toLowerCase())) || [];
  if (reverse) chapters.reverse();
  const add = (files?: File[]) =>
    open({ kind: "chapters", book: book.name, files });
  const start = book.resume || data?.[0];
  return (
    <main onDragOver={(e) => e.preventDefault()} onDrop={(e) => drop(e, add)}>
      <a className="back" href="#library">
        <ArrowLeft />
        Library
      </a>
      <div className="detail">
        <aside>
          <Cover book={book} open={open} />
        </aside>
        <section>
          <h1>{book.name}</h1>
          <div className="buttons">
            {start && (
              <a className="primary" href={route(book.name, start)}>
                <Play fill="currentColor" />
                {book.resume ? "Continue" : "Start reading"}
              </a>
            )}
            <button onClick={() => add()}>
              <Plus />
              Add chapters
            </button>
          </div>
          {!data ? (
            <Status error={error} />
          ) : !data.length ? (
            <div className="drop">
              Drop ZIP, CBZ or RAR files here to add chapters.
            </div>
          ) : (
            <>
              <div className="row">
                <h2>
                  Chapters <small>{data.length}</small>
                </h2>
                <button onClick={() => set(!reverse)}>
                  <ArrowUpDown />
                  {reverse ? "Newest" : "Oldest"}
                </button>
              </div>
              {data.length > 10 && (
                <input
                  type="search"
                  placeholder="Find chapter"
                  aria-label="Find chapter"
                  value={q}
                  onChange={(e) => search(e.target.value)}
                />
              )}
              {!chapters.length && <p>No matching chapters</p>}
              {chapters.slice(0, limit).map((c) => (
                <a className="chapter" key={c} href={route(book.name, c)}>
                  <span>{c}</span>
                  {c === book.resume && <small>Last read</small>}
                  <ChevronRight />
                </a>
              ))}
              {chapters.length > limit && (
                <button onClick={() => more(limit + 100)}>Show more</button>
              )}
            </>
          )}
        </section>
      </div>
    </main>
  );
}
