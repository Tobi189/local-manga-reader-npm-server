import { useState, useEffect, type DragEvent } from "react";
import { Upload, Plus } from "lucide-react";
import { api, notify } from "./api";
import { Dialog } from "./ui";
export type ImportTask = {
  kind: "add" | "cover" | "chapters";
  book?: string;
  files?: File[];
};
export function drop(e: DragEvent, receive: (files: File[]) => void) {
  e.preventDefault();
  e.stopPropagation();
  const files = Array.from(e.dataTransfer.files);
  if (files.length) receive(files);
}
export function Importer({
  task,
  close,
  refresh,
}: {
  task: ImportTask;
  close: () => void;
  refresh: () => void;
}) {
  const batch = task.kind === "chapters",
    create = task.kind === "add";
  const [files, set] = useState(task.files || []),
    [name, title] = useState(""),
    [busy, progress] = useState(""),
    [error, fail] = useState(""),
    [preview, show] = useState("");
  useEffect(() => {
    if (!batch && files[0]) {
      const url = URL.createObjectURL(files[0]);
      show(url);
      return () => URL.revokeObjectURL(url);
    }
  }, [files, batch]);
  async function submit() {
    fail("");
    try {
      if (batch) {
        const errors: string[] = [];
        let successes = 0;
        for (const [i, file] of files.entries()) {
          progress(
            "Uploading and extracting " + (i + 1) + " / " + files.length,
          );
          const body = new FormData();
          body.set("manga", task.book!);
          body.append("archives", file);
          try {
            const [result] = await api<{ error?: string }[]>(
              "/api/chapters/upload",
              body,
            );
            if (result.error) throw Error(result.error);
            successes++;
          } catch (e) {
            errors.push(file.name + " — " + (e as Error).message);
          }
        }
        if (successes) {
          refresh();
          notify("Imported " + successes + " of " + files.length);
        }
        if (errors.length) {
          fail(errors.join("\n"));
          set([]);
          return;
        }
      } else {
        progress("Saving…");
        const body = new FormData();
        if (create) body.set("name", name.trim());
        else body.set("manga", task.book!);
        if (files.length) body.set("cover", files[0]);
        await api(create ? "/api/manga/create" : "/api/cover", body);
        refresh();
        notify(create ? "Manga added" : "Cover updated");
      }
      close();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      progress("");
    }
  }
  return (
    <Dialog
      title={create ? "Add manga" : batch ? "Add chapters" : "Change cover"}
      close={() => {
        if (!busy) close();
      }}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <fieldset disabled={!!busy}>
          {create && (
            <label>
              Manga name
              <input
                autoFocus
                required
                value={name}
                placeholder="Enter title"
                onChange={(e) => title(e.target.value)}
              />
            </label>
          )}
          <label
            className="drop"
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) =>
              drop(e, (f) => {
                if (!busy) set(batch ? f : f.slice(0, 1));
              })
            }
          >
            {preview ? <img src={preview} alt="New cover" /> : <Upload />}
            <b>
              {batch
                ? "Drop archives or browse files"
                : "Drop a cover or browse files"}
            </b>
            <small>
              {batch
                ? "ZIP, CBZ or RAR · 512 MB each"
                : (create ? "Optional · " : "") + "JPG, PNG, WebP, GIF or BMP"}
            </small>
            <input
              type="file"
              aria-label={batch ? "Choose archives" : "Choose cover"}
              multiple={batch}
              accept={
                batch ? ".zip,.cbz,.rar" : ".jpg,.jpeg,.png,.webp,.gif,.bmp"
              }
              onChange={(e) => {
                if (e.target.files?.length) set(Array.from(e.target.files));
              }}
            />
          </label>
          {!!files.length && (
            <div className="review">
              <b>{files.length} selected</b>
              {files.map((f, i) => (
                <div key={i}>{f.name}</div>
              ))}
            </div>
          )}
          {error && <p role="alert">{error}</p>}
          <div className="actions">
            <button type="button" onClick={close}>
              Cancel
            </button>
            <button
              className="primary"
              disabled={create ? !name.trim() : !files.length}
            >
              {busy ||
                (create ? (
                  <>
                    <Plus />
                    Add manga
                  </>
                ) : batch ? (
                  "Import chapters"
                ) : (
                  "Save cover"
                ))}
            </button>
          </div>
        </fieldset>
      </form>
    </Dialog>
  );
}
