"use client";

import React, { useState } from "react";
import { Download, FileText, Loader2, Trash2, Upload } from "lucide-react";
import { toast } from "sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input, Label } from "@/components/ui/input";
import { formatFileSize } from "@/lib/utils";
import { api } from "@/services/api";
import type { TravelDocument, Trip } from "@/types";

const DOC_TYPES = [
  { value: "flight_ticket", label: "Flight Ticket" },
  { value: "hotel_reservation", label: "Hotel Reservation" },
  { value: "train_ticket", label: "Train Ticket" },
  { value: "bus_ticket", label: "Bus Ticket" },
  { value: "identity_document", label: "Identity Document" },
  { value: "other", label: "Other Document" },
];

interface DocumentVaultPanelProps {
  documents: TravelDocument[];
  trips?: Trip[];
  fixedTripId?: string;
  onRefresh: () => Promise<void>;
}

export function DocumentVaultPanel({
  documents,
  trips = [],
  fixedTripId,
  onRefresh,
}: DocumentVaultPanelProps) {
  const [selectedTripId, setSelectedTripId] = useState(fixedTripId || trips[0]?.id || "");
  const [docType, setDocType] = useState("flight_ticket");
  const [notes, setNotes] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [uploading, setUploading] = useState(false);

  const effectiveTripId = fixedTripId || selectedTripId || trips[0]?.id || "";

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveTripId) {
      toast.error("Please create or select a trip before uploading.");
      return;
    }
    if (!file) {
      toast.error("Please choose a file to upload.");
      return;
    }

    setUploading(true);
    try {
      await api.uploadDocument(effectiveTripId, file, docType, notes);
      toast.success("Document uploaded securely");
      setFile(null);
      setNotes("");
      const inputEl = document.getElementById("doc-file-input") as HTMLInputElement | null;
      if (inputEl) inputEl.value = "";
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Upload failed");
    } finally {
      setUploading(false);
    }
  };

  const handleDownload = async (doc: TravelDocument) => {
    try {
      await api.downloadDocumentBlob(doc.id, doc.original_name);
    } catch (err: any) {
      toast.error(err?.message || "Failed to download document");
    }
  };

  const handleDelete = async (docId: string) => {
    try {
      await api.deleteDocument(docId);
      toast.success("Document deleted");
      await onRefresh();
    } catch (err: any) {
      toast.error(err?.message || "Failed to delete document");
    }
  };

  return (
    <div className="space-y-6">
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Upload className="h-4 w-4 text-teal-600" />
            Upload Travel Document
          </CardTitle>
          <CardDescription>
            Supported: PDF, PNG, JPG, WEBP, TXT, DOC, DOCX (max 10 MB). Stored privately for your account.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleUpload} className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4 items-end">
            {!fixedTripId && (
              <div className="space-y-1.5">
                <Label>Associated Trip</Label>
                <select
                  value={effectiveTripId}
                  onChange={(e) => setSelectedTripId(e.target.value)}
                  className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
                >
                  {trips.length === 0 ? (
                    <option value="">No trips available</option>
                  ) : (
                    trips.map((t) => (
                      <option key={t.id} value={t.id}>
                        {t.name}
                      </option>
                    ))
                  )}
                </select>
              </div>
            )}

            <div className="space-y-1.5">
              <Label>Document Category</Label>
              <select
                value={docType}
                onChange={(e) => setDocType(e.target.value)}
                className="flex h-9 w-full rounded-lg border border-slate-200 bg-white px-3 text-sm"
              >
                {DOC_TYPES.map((t) => (
                  <option key={t.value} value={t.value}>
                    {t.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <Label>File *</Label>
              <Input
                id="doc-file-input"
                type="file"
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.doc,.docx"
                onChange={(e) => setFile(e.target.files?.[0] || null)}
              />
            </div>

            <div className="space-y-1.5">
              <Label>Notes (optional)</Label>
              <div className="flex gap-2">
                <Input
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Booking reference…"
                />
                <Button type="submit" disabled={uploading || !effectiveTripId}>
                  {uploading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Upload"}
                </Button>
              </div>
            </div>
          </form>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Stored Documents ({documents.length})</CardTitle>
        </CardHeader>
        <CardContent>
          {documents.length === 0 ? (
            <div className="py-10 text-center text-sm text-slate-500">
              No travel documents uploaded yet.
            </div>
          ) : (
            <div className="divide-y divide-slate-100">
              {documents.map((doc) => (
                <div
                  key={doc.id}
                  className="flex flex-wrap items-center justify-between gap-3 py-3.5"
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-600">
                      <FileText className="h-5 w-5" />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2">
                        <p className="truncate text-sm font-semibold text-slate-900">
                          {doc.original_name}
                        </p>
                        {doc.is_demo && <Badge variant="secondary">Demo</Badge>}
                      </div>
                      <p className="text-xs text-slate-500">
                        <span className="capitalize">{doc.document_type.replace("_", " ")}</span> •{" "}
                        {formatFileSize(doc.file_size)} • Uploaded{" "}
                        {new Date(doc.uploaded_at).toLocaleDateString()}
                        {doc.trip_name ? ` • ${doc.trip_name}` : ""}
                      </p>
                      {doc.notes && <p className="text-[11px] text-slate-400">{doc.notes}</p>}
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      size="sm"
                      variant="outline"
                      onClick={() => handleDownload(doc)}
                    >
                      <Download className="h-3.5 w-3.5" />
                      Download
                    </Button>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="text-rose-600 hover:bg-rose-50 hover:text-rose-700"
                      onClick={() => handleDelete(doc.id)}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
}
