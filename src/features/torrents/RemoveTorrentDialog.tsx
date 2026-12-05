import { useId, useState } from "react";
import { AlertTriangle, LoaderCircle, Trash2 } from "lucide-react";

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
import { getTorrentDisplayName } from "@/lib/torrents";
import { toIpcError, type TorrentSummary } from "@/services/ipc";
import { useTorrentStore } from "@/stores/torrentStore";

interface RemoveTorrentDialogProps {
  torrent: TorrentSummary | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function RemoveTorrentDialog({ torrent, open, onOpenChange }: RemoveTorrentDialogProps) {
  const deleteFilesId = useId();
  const removeTorrent = useTorrentStore((s) => s.removeTorrent);

  const [deleteFiles, setDeleteFiles] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<{ code: string; message: string } | null>(null);

  function handleOpenChange(nextOpen: boolean) {
    if (isSubmitting) return;
    if (!nextOpen) {
      setDeleteFiles(false);
      setSubmitError(null);
    }
    onOpenChange(nextOpen);
  }

  async function handleConfirm() {
    if (!torrent || isSubmitting) return;
    setIsSubmitting(true);
    setSubmitError(null);
    try {
      await removeTorrent(torrent.id, deleteFiles);
      setDeleteFiles(false);
      onOpenChange(false);
    } catch (error) {
      const ipcError = toIpcError(error);
      setSubmitError({ code: ipcError.code, message: ipcError.message });
    } finally {
      setIsSubmitting(false);
    }
  }

  const displayName = torrent ? getTorrentDisplayName(torrent) : "";

  return (
    <Dialog open={open && torrent !== null} onOpenChange={handleOpenChange}>
      <DialogContent className="sm:max-w-md" showCloseButton={!isSubmitting}>
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-sm font-semibold">
            <Trash2 className="text-muted-foreground size-4" aria-hidden="true" />
            Remove Torrent
          </DialogTitle>
          <DialogDescription className="text-xs">
            Remove <span className="text-foreground font-medium">{displayName}</span> from
            TorrentFlow? Downloaded files are kept on disk by default.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <label
            htmlFor={deleteFilesId}
            className="border-border bg-surface-subtle/60 flex cursor-pointer items-start gap-2.5 rounded-md border p-3 text-xs select-none"
          >
            <input
              id={deleteFilesId}
              type="checkbox"
              checked={deleteFiles}
              disabled={isSubmitting}
              onChange={(event) => {
                setDeleteFiles(event.target.checked);
              }}
              className="border-input accent-destructive mt-0.5 size-3.5 rounded"
            />
            <span className="space-y-0.5">
              <span className="text-foreground block font-medium">
                Also permanently delete downloaded files
              </span>
              <span className="tf-caption block text-[11px]">
                Leave unchecked to keep downloaded data in your folder.
              </span>
            </span>
          </label>

          {deleteFiles ? (
            <div
              role="note"
              className="border-destructive/30 bg-status-danger-subtle text-foreground flex items-start gap-2 rounded-md border px-3 py-2 text-xs"
            >
              <AlertTriangle
                className="text-status-danger mt-0.5 size-3.5 shrink-0"
                aria-hidden="true"
              />
              <span>
                Files belonging to <span className="font-medium">{displayName}</span> will be
                permanently deleted after backend path safety checks.
              </span>
            </div>
          ) : null}

          {submitError ? (
            <ErrorState
              compact
              title="Removal failed"
              message={submitError.message}
              code={submitError.code}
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
            variant={deleteFiles ? "destructive" : "default"}
            size="sm"
            disabled={isSubmitting}
            onClick={() => void handleConfirm()}
          >
            {isSubmitting ? (
              <>
                <LoaderCircle className="size-3.5 animate-spin" aria-hidden="true" />
                Removing…
              </>
            ) : deleteFiles ? (
              "Delete Files & Remove"
            ) : (
              "Remove (Keep Files)"
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
