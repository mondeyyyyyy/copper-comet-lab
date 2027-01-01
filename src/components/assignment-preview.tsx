"use client";

import { useState } from "react";

interface PreviewProps {
  assignmentId: string;
  title: string;
  subject?: string;
  onApprove: () => void;
  onReject: () => void;
}

export function AssignmentPreview({ assignmentId, title, subject, onApprove, onReject }: PreviewProps) {
  const [preview, setPreview] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  const loadPreview = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/classroom/preview?id=${assignmentId}`);
      const data = await res.json();
      setPreview(data.preview ?? "no preview available");
    } catch {
      setPreview("failed to load preview");
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="border-2 border-foreground bg-background p-4 space-y-3">
      <div className="flex items-center justify-between">
        <div>
          <p className="font-mono text-sm font-bold uppercase">{title}</p>
          {subject && <p className="font-mono text-xs text-muted-foreground">{subject}</p>}
        </div>
        {!preview && (
          <button
            onClick={loadPreview}
            disabled={loading}
            className="border-2 border-foreground px-3 py-1 font-mono text-xs font-bold uppercase hover:bg-foreground hover:text-background"
          >
            {loading ? "loading..." : "preview"}
          </button>
        )}
      </div>

      {preview && (
        <>
          <div className="border border-foreground/20 bg-foreground/5 p-3 font-mono text-xs whitespace-pre-wrap max-h-60 overflow-y-auto">
            {preview}
          </div>
          <div className="flex gap-2">
            <button
              onClick={onApprove}
              className="flex-1 border-2 border-foreground bg-foreground text-background py-2 font-mono text-xs font-bold uppercase hover:opacity-80"
            >
              submit
            </button>
            <button
              onClick={onReject}
              className="flex-1 border-2 border-foreground py-2 font-mono text-xs font-bold uppercase hover:bg-foreground/10"
            >
              skip
            </button>
          </div>
        </>
      )}
    </div>
  );
}
