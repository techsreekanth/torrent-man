import { useEffect, useId, useState } from "react";
import { FilePlus2, FolderOpen, LoaderCircle } from "lucide-react";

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
import { extractDuplicateTorrentId } from "@/lib/torrents";
import { toIpcError } from "@/services/ipc";
import { useTorrentStore } from "@/stores/torrentStore";

interface AddTorrentDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function AddTorrentDialog({ open, onOpenChange }: AddTorrentDialogProps) {
  const pausedId = useId();

  const downloadDirectory = useTorrentStore((s) => s.downloadDirectory);
  const directoryStatus = useTorrentStore((s) => s.directoryStatus);
  const directoryError = useTorrentStore((s) => s.directoryError);
  const loadDownloadDirectory = useTorrentStore((s) => s.loadDownloadDirectory);
  const changeDownloadDirectory = useTorrentStore((s) => s.changeDownloadDirectory);
  const addTorrentFile = useTorrentStore((s) => s.addTorrentFile);
  const selectTorrent = useTorrentStore((s) => s.selectTorrent);

  const [paused, setPaused] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [cancelledNotice, setCancelledNotice] = useState(false);
  const [submitError, setSubmitError] = useState<{ code: string; message: string } | null>(null);
  const [duplicateId, setDuplicateId] = useState<string | null>(null);

  useEffect(() => {
    if (open && downloadDirectory === null) {
      void loadDownloadDirectory();
    }
  }, [open, downloadDirectory, loadDownloadDirectory]);

  function resetForm() {
    setPaused(false);
    setCancelledNotice(false);
    setSubmitError(null);
    setDuplicateId(null);
  }

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting) return;
    if (!nextOpen) {
      resetForm();
    }
    onOpenChange(nextOpen);
  }

  async function handleChooseFile() {
    if (isSubmitting) return;
    setIsSubmitting(true);
    setCancelledNotice(false);
    setSubmitError(null);
    setDuplicateId(null);

    try {
      const added = await addTorrentFile(paused);
      if (added === null) {
        setCancelledNotice(true);
        return;
      }
      resetForm();
      onOpenChange(false);
    } catch (error) {
      const ipcError = toIpcError(error);
      if (ipcError.code === "TORRENT_ALREADY_EXISTS") {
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
            <FilePlus2 className="text-accent-text size-4" aria-hidden="true" />
            Add Torrent File
          </DialogTitle>
          <DialogDescription className="text-xs">
            Confirm your download location, then select a{" "}
            <code className="tf-mono-meta">.torrent</code> file via the native macOS picker.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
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

          {cancelledNotice ? (
            <p role="status" className="tf-caption">
              No file selected. Choose a <code className="tf-mono-meta">.torrent</code> file or
              cancel.
            </p>
          ) : null}

          {submitError ? (
            <ErrorState
              compact
              title={duplicateId ? "Duplicate torrent" : "Invalid torrent file"}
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
        </div>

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
          <Button
            type="button"
            size="sm"
            disabled={isSubmitting}
            onClick={() => void handleChooseFile()}
          >
            {isSubmitting ? (
              <>
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                Waiting for file…
              </>
            ) : (
              "Choose .torrent File…"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
