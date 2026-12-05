import { useEffect, useId, useState, type SubmitEvent } from "react";
import { ClipboardPaste, FolderOpen, Link2, LoaderCircle } from "lucide-react";

import { ErrorState } from "@/components/states/ErrorState";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { extractDuplicateTorrentId, validateMagnetInput } from "@/lib/torrents";
import { toIpcError } from "@/services/ipc";
import { useTorrentStore } from "@/stores/torrentStore";

interface AddMagnetDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddMagnetDialog({ open, onOpenChange }: AddMagnetDialogProps) {
  const inputId = useId();
  const errorId = useId();
  const pausedId = useId();

  const downloadDirectory = useTorrentStore((s) => s.downloadDirectory);
  const directoryStatus = useTorrentStore((s) => s.directoryStatus);
  const directoryError = useTorrentStore((s) => s.directoryError);
  const loadDownloadDirectory = useTorrentStore((s) => s.loadDownloadDirectory);
  const changeDownloadDirectory = useTorrentStore((s) => s.changeDownloadDirectory);
  const addMagnet = useTorrentStore((s) => s.addMagnet);
  const selectTorrent = useTorrentStore((s) => s.selectTorrent);

  const [magnet, setMagnet] = useState("");
  const [paused, setPaused] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [fieldError, setFieldError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<{ code: string; message: string } | null>(null);
  const [duplicateId, setDuplicateId] = useState<string | null>(null);
  const [clipboardHint, setClipboardHint] = useState<string | null>(null);

  const canPasteFromClipboard =
    typeof navigator !== "undefined" &&
    "clipboard" in navigator &&
    typeof navigator.clipboard.readText === "function";

  useEffect(() => {
    if (open && downloadDirectory === null) {
      void loadDownloadDirectory();
    }
  }, [open, downloadDirectory, loadDownloadDirectory]);

  function resetForm() {
    setMagnet("");
    setPaused(false);
    setFieldError(null);
    setSubmitError(null);
    setDuplicateId(null);
    setClipboardHint(null);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting) return;
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  }

  async function handlePaste() {
    if (!canPasteFromClipboard || isSubmitting) return;
    setClipboardHint(null);
    try {
      const text = await navigator.clipboard.readText();
      if (text.trim().length === 0) {
        setClipboardHint("Clipboard is empty.");
        return;
      }
      setMagnet(text.trim());
      setFieldError(null);
      setSubmitError(null);
      setDuplicateId(null);
    } catch {
      setClipboardHint("Clipboard access unavailable — paste with ⌘V.");
    }
  }

  async function handleSubmit(event: SubmitEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const validationError = validateMagnetInput(magnet);
    if (validationError) {
      setFieldError(validationError);
      setSubmitError(null);
      setDuplicateId(null);
      return;
    }

    setIsSubmitting(true);
    setFieldError(null);
    setSubmitError(null);
    setDuplicateId(null);

    try {
      await addMagnet(magnet, paused);
      resetForm();
      onOpenChange(false);
    } catch (error) {
      const ipcError = toIpcError(error);
      if (ipcError.code === "INVALID_MAGNET") {
        setFieldError(ipcError.message);
      } else if (ipcError.code === "TORRENT_ALREADY_EXISTS") {
        const existingId = extractDuplicateTorrentId(ipcError);
        if (existingId) {
          selectTorrent(existingId);
        }
        setDuplicateId(existingId);
        setSubmitError({
          code: ipcError.code,
          message: "This torrent is already in your list.",
        });
      } else {
        setSubmitError({ code: ipcError.code, message: ipcError.message });
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-lg" showCloseButton={!isSubmitting}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
            <Link2 className="text-accent-text size-4" aria-hidden="true" />
            Add Magnet Link
          </DialogTitle>
          <DialogDescription className="text-xs">
            Paste a BitTorrent v1 magnet URI. Metadata is fetched in the background after adding.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={(event) => void handleSubmit(event)} className="space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <label htmlFor={inputId} className="text-foreground text-xs font-medium">
                Magnet link
              </label>
              {canPasteFromClipboard ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="xs"
                  disabled={isSubmitting}
                  onClick={() => void handlePaste()}
                  className="text-muted-foreground hover:text-foreground h-6 gap-1 px-1.5 text-[11px]"
                >
                  <ClipboardPaste className="size-3" aria-hidden="true" />
                  Paste
                </Button>
              ) : null}
            </div>

            <Input
              id={inputId}
              type="text"
              value={magnet}
              disabled={isSubmitting}
              autoFocus
              spellCheck={false}
              autoComplete="off"
              placeholder="magnet:?xt=urn:btih:..."
              aria-invalid={fieldError !== null}
              aria-describedby={fieldError !== null ? errorId : undefined}
              onChange={(event) => {
                setMagnet(event.target.value);
                if (fieldError) setFieldError(null);
                if (submitError) setSubmitError(null);
                if (duplicateId) setDuplicateId(null);
              }}
              className="tf-mono-meta h-8 text-xs md:text-xs"
            />

            {fieldError ? (
              <p id={errorId} role="alert" className="text-status-danger text-xs">
                {fieldError}
              </p>
            ) : clipboardHint ? (
              <p className="tf-caption">{clipboardHint}</p>
            ) : null}
          </div>

          <div className="border-border bg-surface-subtle/60 space-y-2 rounded-md border p-3">
            <div className="flex items-center justify-between gap-3">
              <div className="min-w-0">
                <p className="text-foreground text-xs font-medium">Download folder</p>
                <p className="tf-mono-meta text-muted-foreground mt-0.5 truncate text-[11px]">
                  {directoryStatus === "loading"
                    ? "Loading default folder…"
                    : (downloadDirectory ?? "Default Downloads folder")}
                </p>
              </div>
              <Button
                type="button"
                variant="outline"
                size="xs"
                disabled={isSubmitting || directoryStatus === "saving"}
                onClick={() => void changeDownloadDirectory()}
                className="shrink-0"
              >
                <FolderOpen className="size-3" aria-hidden="true" />
                {directoryStatus === "saving" ? "Choosing…" : "Change…"}
              </Button>
            </div>
            <p className="tf-caption text-[11px]">
              Sets the default save folder used for new torrents.
            </p>
            {directoryError ? (
              <ErrorState
                compact
                title="Invalid folder"
                message={directoryError.message}
                code={directoryError.code}
              />
            ) : null}
          </div>

          <label
            htmlFor={pausedId}
            className="flex cursor-pointer items-center gap-2 text-xs select-none"
          >
            <input
              id={pausedId}
              type="checkbox"
              checked={paused}
              disabled={isSubmitting}
              onChange={(event) => {
                setPaused(event.target.checked);
              }}
              className="border-input accent-primary size-3.5 rounded"
            />
            <span className="text-foreground">Add in paused state</span>
          </label>

          {submitError ? (
            <ErrorState
              compact
              title={duplicateId ? "Duplicate torrent" : "Could not add magnet"}
              message={submitError.message}
              code={submitError.code}
              onRetry={
                duplicateId
                  ? () => {
                      selectTorrent(duplicateId);
                      handleOpenChange(false);
                    }
                  : undefined
              }
              retryLabel={duplicateId ? "View existing" : undefined}
            />
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              size="sm"
              disabled={isSubmitting}
              onClick={() => {
                handleOpenChange(false);
              }}
            >
              Cancel
            </Button>
            <Button type="submit" size="sm" disabled={isSubmitting}>
              {isSubmitting ? (
                <>
                  <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                  Adding…
                </>
              ) : (
                "Add Magnet"
              )}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
