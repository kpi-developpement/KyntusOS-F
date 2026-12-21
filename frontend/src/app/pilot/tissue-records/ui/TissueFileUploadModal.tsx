"use client";

import React, { useState, useEffect, useRef, useCallback } from "react";
import {
  X,
  UploadCloud,
  Layers,
  CheckCircle,
  Terminal,
  ShieldAlert,
  Trash2,
  Activity,
  GripVertical,
  Save,
  XCircle,
  RefreshCw,
  Clock,
  History,
  Sparkles,
} from "lucide-react";
import { LuxuryModalPortal, MorphButton } from "../components/TissueMorphPrimitives";

const API_BASE = "";

interface BatchFileResult {
  filename: string;
  status: "PENDING" | "UPLOADING" | "SUCCESS" | "DUPLICATE_ONLY" | "ERROR";
  totalRows?: number;
  insertedRows?: number;
  duplicateRows?: number;
  routedMonths?: string;
  message?: string;
}

interface ImportLogEntry {
  id: number;
  filename: string;
  status: string;
  totalRows?: number;
  insertedRows?: number;
  duplicateRows?: number;
  routedMonths?: string;
  errorMessage?: string;
  importedAt: string;
}

interface TissueFileUploadModalProps {
  isOpen: boolean;
  onClose: () => void;
  onUploadSuccess?: (isTotalSuccess?: boolean) => void;
  onSecurityAlert?: (errors: string[]) => void;
  defaultCategory: string;
  defaultYear: number;
  defaultMonth: number;
  onFileDeleted?: () => void;
}

export default function TissueFileUploadModal({
  isOpen,
  onClose,
  onUploadSuccess,
  onSecurityAlert,
  defaultCategory,
  defaultYear,
  defaultMonth,
  onFileDeleted,
}: TissueFileUploadModalProps) {
  const [files, setFiles] = useState<File[]>([]);
  const [category, setCategory] = useState<string>(defaultCategory || "RACC");
  const [year, setYear] = useState<number>(defaultYear || new Date().getFullYear());
  const [month, setMonth] = useState<number>(defaultMonth || new Date().getMonth() + 1);

  const [importedFiles, setImportedFiles] = useState<string[]>([]);
  const [importLogs, setImportLogs] = useState<ImportLogEntry[]>([]);
  const [loadingFiles, setLoadingFiles] = useState(false);

  const [isDraggingOver, setIsDraggingOver] = useState(false);
  const [isDropHovered, setIsDropHovered] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [uploadStats, setUploadStats] = useState({ current: 0, total: 0, percentage: 0 });
  const [batchResults, setBatchResults] = useState<BatchFileResult[]>([]);
  const [isUploading, setIsUploading] = useState(false);

  const [draggedImportedIndex, setDraggedImportedIndex] = useState<number | null>(null);
  const [isOrderModified, setIsOrderModified] = useState(false);
  const [isSavingOrder, setIsSavingOrder] = useState(false);

  const fetchImportedFilesAndLogs = useCallback(
    (cat = defaultCategory, yr = defaultYear, mo = defaultMonth) => {
      setLoadingFiles(true);
      Promise.all([
        fetch(`${API_BASE}/api/tissue-records/imported-files?category=${cat}&year=${yr}&month=${mo}`)
          .then((res) => (res.ok ? res.json() : []))
          .catch(() => []),
        fetch(`${API_BASE}/api/tissue-secure-upload/logs?category=${cat}&year=${yr}&month=${mo}`)
          .then((res) => (res.ok ? res.json() : []))
          .catch(() => []),
      ])
        .then(([filesData, logsData]) => {
          setImportedFiles(filesData || []);
          setImportLogs(logsData || []);
          setIsOrderModified(false);
        })
        .finally(() => setLoadingFiles(false));
    },
    [defaultCategory, defaultYear, defaultMonth]
  );

  useEffect(() => {
    if (isOpen) {
      setCategory(defaultCategory);
      setYear(defaultYear);
      setMonth(defaultMonth);
      fetchImportedFilesAndLogs(defaultCategory, defaultYear, defaultMonth);
      setUploadStats({ current: 0, total: 0, percentage: 0 });
      setBatchResults([]);
      setIsUploading(false);
    } else {
      setFiles([]);
      setIsDraggingOver(false);
      setIsDropHovered(false);
      setUploadStats({ current: 0, total: 0, percentage: 0 });
      setBatchResults([]);
      setIsUploading(false);
    }
  }, [isOpen, defaultCategory, defaultYear, defaultMonth, fetchImportedFilesAndLogs]);

  // Escape key closes modal when not uploading
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isUploading) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, isUploading, onClose]);

  const handleDragOver = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    if (!isUploading) setIsDraggingOver(true);
  };

  const handleDragLeave = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setIsDraggingOver(false);
    if (!isUploading && e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      const droppedFiles = Array.from(e.dataTransfer.files).filter((f) =>
        f.name.toLowerCase().match(/\.(xlsx|xls|csv)$/)
      );
      if (droppedFiles.length > 0) {
        setFiles((prev) => [...prev, ...droppedFiles]);
      } else {
        alert("CRITICAL ERROR: INVALID PAYLOAD FORMAT.");
      }
    }
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      setFiles((prev) => [...prev, ...Array.from(e.target.files!)]);
      e.target.value = "";
    }
  };

  const removeFile = (e: React.MouseEvent, indexToRemove: number) => {
    e.stopPropagation();
    setFiles((prev) => prev.filter((_, index) => index !== indexToRemove));
  };

  const executeBatchUpload = async () => {
    if (!files || files.length === 0) return;

    setIsUploading(true);
    setUploadStats({ current: 0, total: files.length, percentage: 0 });
    const currentErrors: string[] = [];
    let uploadHasErrors = false;

    const getFileRank = (filename: string) => {
      const pMatch = filename.match(/^(\d+)-/);
      if (pMatch) return parseInt(pMatch[1], 10);
      const dMatch = filename.match(/(\d{2})(\d{2})(\d{4})/);
      if (dMatch) return parseInt(`${dMatch[3]}${dMatch[2]}${dMatch[1]}`, 10);
      return 999999999;
    };
    const sortedNewFiles = [...files].sort((a, b) => getFileRank(a.name) - getFileRank(b.name));

    setBatchResults(sortedNewFiles.map((f) => ({ filename: f.name, status: "PENDING" })));

    try {
      for (let i = 0; i < sortedNewFiles.length; i++) {
        const file = sortedNewFiles[i];
        setUploadStats({
          current: i + 1,
          total: sortedNewFiles.length,
          percentage: Math.round((i / sortedNewFiles.length) * 100),
        });

        setBatchResults((prev) =>
          prev.map((item, idx) =>
            idx === i ? { ...item, status: "UPLOADING", message: "Traitement en cours..." } : item
          )
        );

        const formData = new FormData();
        formData.append("file", file);

        try {
          const res = await fetch(
            `${API_BASE}/api/tissue-secure-upload/import/1?year=${year}&month=${month}&category=${category}&fileRank=${
              importedFiles.length + i + 1
            }`,
            {
              method: "POST",
              body: formData,
            }
          );

          const data = await res.json().catch(() => ({}));

          if (!res.ok) {
            const errMsg = data.error || `Erreur serveur (HTTP ${res.status})`;
            currentErrors.push(`[${file.name}] : ${errMsg}`);
            uploadHasErrors = true;
            setBatchResults((prev) =>
              prev.map((item, idx) =>
                idx === i ? { ...item, status: "ERROR", message: errMsg } : item
              )
            );
          } else {
            const st = data.status === "DUPLICATE_ONLY" ? "DUPLICATE_ONLY" : "SUCCESS";
            setBatchResults((prev) =>
              prev.map((item, idx) =>
                idx === i
                  ? {
                      ...item,
                      status: st,
                      totalRows: data.totalRows,
                      insertedRows: data.insertedRows,
                      duplicateRows: data.duplicateRows,
                      routedMonths: data.routedMonths,
                      message: data.message,
                    }
                  : item
              )
            );
          }
        } catch (netErr) {
          const errMsg = netErr instanceof Error ? netErr.message : "Erreur réseau";
          currentErrors.push(`[${file.name}] : ${errMsg}`);
          uploadHasErrors = true;
          setBatchResults((prev) =>
            prev.map((item, idx) =>
              idx === i ? { ...item, status: "ERROR", message: errMsg } : item
            )
          );
        }

        if (i < sortedNewFiles.length - 1) {
          await new Promise((resolve) => setTimeout(resolve, 600));
        }
      }

      setUploadStats({
        current: sortedNewFiles.length,
        total: sortedNewFiles.length,
        percentage: 100,
      });

      if (uploadHasErrors && onSecurityAlert) {
        onSecurityAlert(currentErrors);
      }

      if (onUploadSuccess) onUploadSuccess(false);
      fetchImportedFilesAndLogs(category, year, month);
      setFiles([]);
    } catch (error) {
      console.error("TISSUE BATCH UPLOAD ERROR:", error);
    } finally {
      setIsUploading(false);
    }
  };

  const handleDeleteImportedFile = async (filename: string) => {
    if (!window.confirm(`⚠️ ELIMINATE TISSUE PAYLOAD?\n\n${filename}`)) return;
    try {
      const res = await fetch(
        `${API_BASE}/api/tissue-records/delete-file?category=${category}&year=${year}&month=${month}&filename=${encodeURIComponent(
          filename
        )}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        fetchImportedFilesAndLogs(category, year, month);
        if (onFileDeleted) onFileDeleted();
      }
    } catch (error) {
      console.error("Error deleting Tissue file", error);
    }
  };

  const handleDragStartImported = (index: number) => {
    setDraggedImportedIndex(index);
  };

  const handleDragOverImported = (e: React.DragEvent<HTMLLIElement>, index: number) => {
    e.preventDefault();
    if (draggedImportedIndex === null || draggedImportedIndex === index) return;

    const newFiles = [...importedFiles];
    const draggedFile = newFiles[draggedImportedIndex];
    newFiles.splice(draggedImportedIndex, 1);
    newFiles.splice(index, 0, draggedFile);

    setDraggedImportedIndex(index);
    setImportedFiles(newFiles);
    setIsOrderModified(true);
  };

  const handleDragEndImported = () => {
    setDraggedImportedIndex(null);
  };

  const saveNewOrder = async () => {
    setIsSavingOrder(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/tissue-secure-upload/reorder?category=${category}&year=${year}&month=${month}`,
        {
          method: "PUT",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(importedFiles),
        }
      );
      if (res.ok) {
        setIsOrderModified(false);
        if (onUploadSuccess) onUploadSuccess(false);
      }
    } catch (error) {
      console.error(error);
    } finally {
      setIsSavingOrder(false);
    }
  };

  const renderStatusBadge = (status: string) => {
    if (status === "SUCCESS") {
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            padding: "2px 9px",
            borderRadius: "999px",
            fontSize: "0.69rem",
            fontWeight: 750,
            backgroundColor: "#ecfdf5",
            color: "#065f46",
            border: "1px solid rgba(16, 185, 129, 0.35)",
            whiteSpace: "nowrap",
          }}
        >
          <CheckCircle size={12} /> PASSÉ
        </span>
      );
    }
    if (status === "DUPLICATE_ONLY") {
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            padding: "2px 9px",
            borderRadius: "999px",
            fontSize: "0.69rem",
            fontWeight: 750,
            backgroundColor: "#fffbeb",
            color: "#92400e",
            border: "1px solid rgba(245, 158, 11, 0.4)",
            whiteSpace: "nowrap",
          }}
        >
          <RefreshCw size={12} /> DÉJÀ INTÉGRÉ
        </span>
      );
    }
    if (status === "ERROR") {
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            padding: "2px 9px",
            borderRadius: "999px",
            fontSize: "0.69rem",
            fontWeight: 750,
            backgroundColor: "#fff1f2",
            color: "#be123c",
            border: "1px solid rgba(244, 63, 94, 0.38)",
            whiteSpace: "nowrap",
          }}
        >
          <XCircle size={12} /> ÉCHEC
        </span>
      );
    }
    if (status === "UPLOADING") {
      return (
        <span
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: "4px",
            padding: "2px 9px",
            borderRadius: "999px",
            fontSize: "0.69rem",
            fontWeight: 750,
            backgroundColor: "#f0fdfa",
            color: "#0f766e",
            border: "1px solid rgba(20, 184, 166, 0.4)",
            whiteSpace: "nowrap",
          }}
        >
          <Activity size={12} /> EN COURS...
        </span>
      );
    }
    return (
      <span
        style={{
          display: "inline-flex",
          alignItems: "center",
          gap: "4px",
          padding: "2px 9px",
          borderRadius: "999px",
          fontSize: "0.69rem",
          fontWeight: 700,
          backgroundColor: "#f1f5f9",
          color: "#475569",
          border: "1px solid rgba(148, 163, 184, 0.35)",
          whiteSpace: "nowrap",
        }}
      >
        <Clock size={12} /> EN ATTENTE
      </span>
    );
  };

  return (
    <LuxuryModalPortal
      isOpen={isOpen}
      onClose={onClose}
      locked={isUploading}
      width="740px"
      accent="emerald"
    >
      {/* Editorial Luxury Header */}
      <div
        style={{
          display: "flex",
          justifyContent: "space-between",
          alignItems: "center",
          padding: "1.35rem 1.75rem 1.1rem",
          borderBottom: "1px solid rgba(15, 30, 61, 0.08)",
          background: "linear-gradient(180deg, #fafdfb 0%, #ffffff 100%)",
          flexShrink: 0,
          gap: "12px",
          flexWrap: "wrap",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", gap: "13px" }}>
          <div
            style={{
              width: "44px",
              height: "44px",
              borderRadius: "13px",
              background: "linear-gradient(145deg, #059669 0%, #0d9488 100%)",
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              boxShadow:
                "0 10px 22px -6px rgba(5, 150, 105, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.35)",
              flexShrink: 0,
            }}
          >
            <Layers color="#ffffff" size={20} strokeWidth={2.2} />
          </div>
          <div>
            <h2
              style={{
                color: "#0f1e3d",
                margin: 0,
                fontSize: "1.22rem",
                fontWeight: 700,
                letterSpacing: "-0.025em",
                lineHeight: 1.15,
              }}
            >
              Tissue{" "}
              <em className="kx-serif" style={{ color: "#059669", fontWeight: 400 }}>
                Payload Uplink
              </em>
            </h2>
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "8px",
                marginTop: "5px",
                flexWrap: "wrap",
              }}
            >
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "2px 9px",
                  borderRadius: "999px",
                  background: "#ecfdf5",
                  border: "1px solid rgba(16, 185, 129, 0.3)",
                  color: "#065f46",
                  fontSize: "0.71rem",
                  fontWeight: 750,
                  letterSpacing: "0.04em",
                }}
              >
                SECTEUR · {category}
              </span>
              <span
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "5px",
                  padding: "2px 9px",
                  borderRadius: "999px",
                  background: "#f0fdfa",
                  border: "1px solid rgba(20, 184, 166, 0.3)",
                  color: "#0f766e",
                  fontSize: "0.71rem",
                  fontWeight: 750,
                  letterSpacing: "0.04em",
                }}
              >
                CYCLE · {String(month).padStart(2, "0")}/{year}
              </span>
            </div>
          </div>
        </div>

        <MorphButton
          variant="danger"
          onClick={onClose}
          disabled={isUploading}
          style={{ padding: "0.45rem 0.6rem" }}
          title="Fermer (Échap)"
        >
          <X size={18} />
        </MorphButton>
      </div>

      {/* Scrollable Body */}
      <div
        style={{
          flex: 1,
          overflowY: "auto",
          padding: "1.35rem 1.75rem 1.6rem",
          background: "#fbfdfc",
        }}
        className="tissue-scroll"
      >
        {/* LIVE BATCH RESULTS */}
        {batchResults.length > 0 && (
          <div
            style={{
              marginBottom: "1.1rem",
              padding: "1rem 1.1rem",
              background: "#ffffff",
              borderRadius: "16px",
              border: "1px solid rgba(15, 30, 61, 0.08)",
              borderLeft: "4px solid #059669",
              boxShadow: "0 8px 24px -14px rgba(15, 30, 61, 0.12)",
            }}
          >
            <div
              style={{
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                marginBottom: "8px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <Activity size={16} color="#059669" />
                <span style={{ color: "#0f1e3d", fontSize: "0.84rem", fontWeight: 800 }}>
                  RÉSULTAT D&apos;INJECTION ({uploadStats.current} / {uploadStats.total})
                </span>
              </div>
              {!isUploading && (
                <MorphButton
                  variant="ghost"
                  onClick={() => {
                    setBatchResults([]);
                    setUploadStats({ current: 0, total: 0, percentage: 0 });
                  }}
                  style={{ padding: "0.3rem 0.7rem", fontSize: "0.72rem" }}
                >
                  Effacer ce résumé
                </MorphButton>
              )}
            </div>

            {isUploading && (
              <div
                style={{
                  width: "100%",
                  height: "7px",
                  backgroundColor: "#e2e8f0",
                  borderRadius: "999px",
                  overflow: "hidden",
                  marginBottom: "10px",
                }}
              >
                <div
                  style={{
                    width: `${uploadStats.percentage}%`,
                    height: "100%",
                    background: "linear-gradient(90deg, #059669, #10b981, #14b8a6)",
                    transition: "width 0.35s ease",
                  }}
                />
              </div>
            )}

            <div
              style={{
                display: "flex",
                flexDirection: "column",
                gap: "6px",
                maxHeight: "180px",
                overflowY: "auto",
              }}
              className="tissue-scroll"
            >
              {batchResults.map((res, idx) => (
                <div
                  key={idx}
                  style={{
                    padding: "8px 10px",
                    borderRadius: "10px",
                    backgroundColor:
                      res.status === "ERROR"
                        ? "#fff1f2"
                        : res.status === "SUCCESS"
                        ? "#f4fbf8"
                        : res.status === "DUPLICATE_ONLY"
                        ? "#fffbeb"
                        : "#ffffff",
                    border: `1px solid ${
                      res.status === "ERROR"
                        ? "rgba(244, 63, 94, 0.34)"
                        : res.status === "SUCCESS"
                        ? "rgba(16, 185, 129, 0.28)"
                        : res.status === "DUPLICATE_ONLY"
                        ? "rgba(245, 158, 11, 0.32)"
                        : "rgba(15, 30, 61, 0.08)"
                    }`,
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <span
                      style={{
                        color: "#0f1e3d",
                        fontFamily: "var(--k-font-mono)",
                        fontSize: "0.8rem",
                        fontWeight: 700,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {res.filename}
                    </span>
                    {renderStatusBadge(res.status)}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      flexWrap: "wrap",
                      gap: "8px",
                      alignItems: "center",
                      fontSize: "0.74rem",
                      color: res.status === "ERROR" ? "#be123c" : "#475569",
                    }}
                  >
                    {res.status === "ERROR" ? (
                      <span>{res.message}</span>
                    ) : res.totalRows !== undefined ? (
                      <>
                        <span>
                          Lues: <strong style={{ color: "#0f1e3d" }}>{res.totalRows}</strong>
                        </span>
                        <span style={{ color: "#059669" }}>
                          Nouvelles: <strong>+{res.insertedRows || 0}</strong>
                        </span>
                        <span style={{ color: "#0f1e3d" }}>
                          Doublons: <strong>{res.duplicateRows || 0}</strong>
                        </span>
                        {res.routedMonths && (
                          <span
                            style={{
                              backgroundColor: "#ccfbf1",
                              color: "#0f766e",
                              padding: "1px 6px",
                              borderRadius: "10px",
                              fontWeight: 700,
                            }}
                          >
                            → {res.routedMonths}
                          </span>
                        )}
                      </>
                    ) : (
                      <span>{res.message || "En file d'attente..."}</span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Drag & Drop Zone */}
        {!isUploading && (
          <div
            onDragOver={handleDragOver}
            onDragLeave={handleDragLeave}
            onDrop={handleDrop}
            onMouseEnter={() => setIsDropHovered(true)}
            onMouseLeave={() => setIsDropHovered(false)}
            onClick={() => files.length === 0 && fileInputRef.current?.click()}
            data-cursor={files.length === 0 ? "Parcourir" : undefined}
            data-cursor-tone="emerald"
            data-cursor-morph={files.length === 0 ? "pill" : undefined}
            style={{
              border:
                isDraggingOver || isDropHovered
                  ? "1.5px dashed #059669"
                  : files.length > 0
                  ? "1.5px solid rgba(16, 185, 129, 0.5)"
                  : "1.5px dashed rgba(15, 30, 61, 0.16)",
              borderRadius: isDraggingOver ? "22px" : "18px",
              padding: "1.55rem 1.35rem",
              textAlign: "center",
              cursor: files.length === 0 ? "pointer" : "default",
              background: isDraggingOver
                ? "linear-gradient(135deg, #ecfdf5 0%, #f0fdfa 100%)"
                : isDropHovered && files.length === 0
                ? "linear-gradient(180deg, #ffffff 0%, #f2fbf7 100%)"
                : "#ffffff",
              transform: isDraggingOver
                ? "scale(1.01)"
                : isDropHovered && files.length === 0
                ? "translateY(-2px)"
                : "scale(1)",
              boxShadow:
                isDraggingOver || (isDropHovered && files.length === 0)
                  ? "0 18px 36px -16px rgba(5, 150, 105, 0.25)"
                  : "0 2px 8px rgba(15, 30, 61, 0.03)",
              transition: "all 0.26s cubic-bezier(0.22, 1, 0.36, 1)",
              position: "relative",
              marginBottom: "0.9rem",
            }}
          >
            <input
              type="file"
              ref={fileInputRef}
              accept=".xlsx, .xls, .csv"
              multiple
              style={{ display: "none" }}
              onChange={handleFileSelect}
            />

            {files.length > 0 ? (
              <div>
                <div
                  style={{
                    position: "relative",
                    width: "44px",
                    height: "44px",
                    margin: "0 auto 10px",
                    borderRadius: "13px",
                    background: "#ecfdf5",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    cursor: "pointer",
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  title="Ajouter d'autres fichiers"
                >
                  <Layers size={24} color="#059669" />
                  <div
                    style={{
                      position: "absolute",
                      bottom: "-5px",
                      right: "-8px",
                      background: "linear-gradient(135deg, #059669 0%, #0d9488 100%)",
                      borderRadius: "999px",
                      padding: "1px 7px",
                      color: "#ffffff",
                      fontSize: "0.7rem",
                      fontWeight: 800,
                      boxShadow: "0 4px 10px rgba(5, 150, 105, 0.35)",
                    }}
                  >
                    {files.length}
                  </div>
                </div>
                <div
                  className="tissue-scroll"
                  style={{
                    maxHeight: "110px",
                    overflowY: "auto",
                    textAlign: "left",
                    background: "#f8fafc",
                    padding: "8px 10px",
                    borderRadius: "11px",
                    border: "1px solid rgba(15, 30, 61, 0.08)",
                  }}
                >
                  {files.map((f, i) => (
                    <div
                      key={i}
                      style={{
                        display: "flex",
                        justifyContent: "space-between",
                        alignItems: "center",
                        borderBottom:
                          i === files.length - 1
                            ? "none"
                            : "1px solid rgba(15, 30, 61, 0.06)",
                        padding: "5px 4px",
                      }}
                    >
                      <span
                        style={{
                          color: "#0f1e3d",
                          fontFamily: "var(--k-font-mono)",
                          fontSize: "0.8rem",
                          fontWeight: 600,
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          maxWidth: "85%",
                        }}
                      >
                        {f.name}
                      </span>
                      <button
                        type="button"
                        onClick={(e) => removeFile(e, i)}
                        style={{
                          background: "none",
                          border: "none",
                          cursor: "pointer",
                          display: "flex",
                          padding: "2px",
                        }}
                        aria-label={`Retirer ${f.name}`}
                      >
                        <X size={15} color="#e11d48" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div>
                <div
                  style={{
                    width: "52px",
                    height: "52px",
                    margin: "0 auto 10px",
                    borderRadius: "16px",
                    background:
                      isDraggingOver || isDropHovered
                        ? "linear-gradient(135deg, #059669 0%, #0d9488 100%)"
                        : "#ecfdf5",
                    border: "1px solid rgba(16, 185, 129, 0.24)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    transition: "all 0.28s cubic-bezier(0.34, 1.56, 0.64, 1)",
                    transform:
                      isDraggingOver || isDropHovered
                        ? "translateY(-4px) scale(1.06)"
                        : "translateY(0)",
                    boxShadow:
                      isDraggingOver || isDropHovered
                        ? "0 10px 22px -6px rgba(5, 150, 105, 0.45)"
                        : "none",
                  }}
                >
                  <UploadCloud
                    size={24}
                    color={isDraggingOver || isDropHovered ? "#ffffff" : "#059669"}
                  />
                </div>
                <p
                  style={{
                    color: "#0f1e3d",
                    margin: "0 0 4px 0",
                    fontSize: "0.93rem",
                    fontWeight: 700,
                    letterSpacing: "-0.01em",
                  }}
                >
                  {isDraggingOver
                    ? "Relâchez les fichiers Tissue pour préparer le lot…"
                    : "Glissez-déposez vos fichiers Tissue (.xlsx, .xls, .csv)"}
                </p>
                <p style={{ color: "#64748b", margin: 0, fontSize: "0.76rem" }}>
                  ou cliquez pour parcourir · Auto-détection du séparateur (&apos;;&apos; /
                  &apos;,&apos;) &amp; UTF-8 / Windows-1252
                </p>
              </div>
            )}
          </div>
        )}

        {/* Action Submit CTA — crisp pearl bar when idle, vivid emerald jewel button when armed */}
        {!isUploading &&
          (files.length > 0 ? (
            <MorphButton
              variant="primary"
              onClick={executeBatchUpload}
              cursorLabel="Injecter"
              style={{
                width: "100%",
                padding: "0.9rem",
                fontSize: "0.9rem",
                fontWeight: 750,
                marginBottom: "1.15rem",
              }}
            >
              <Sparkles size={16} />
              {`Lancer l'injection sécurisée (${files.length} ${
                files.length === 1 ? "fichier" : "fichiers"
              })`}
            </MorphButton>
          ) : (
            <div
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  fileInputRef.current?.click();
                }
              }}
              style={{
                width: "100%",
                padding: "0.82rem 1rem",
                borderRadius: "13px",
                background: "#f1f5f9",
                border: "1px solid rgba(15, 30, 61, 0.08)",
                color: "#64748b",
                fontSize: "0.83rem",
                fontWeight: 650,
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
                gap: "8px",
                marginBottom: "1.15rem",
                cursor: "pointer",
                transition: "background-color 0.2s ease, color 0.2s ease",
              }}
            >
              <UploadCloud size={16} />
              Sélectionnez un ou plusieurs fichiers pour activer l&apos;injection
            </div>
          ))}

        {/* PERSISTENT INJECTION HISTORY */}
        <div
          style={{
            marginBottom: "1rem",
            padding: "1.05rem 1.15rem",
            background: "#ffffff",
            borderRadius: "16px",
            border: "1px solid rgba(15, 30, 61, 0.08)",
            boxShadow: "0 4px 16px -10px rgba(15, 30, 61, 0.08)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "10px",
            }}
          >
            <h3
              style={{
                color: "#0f1e3d",
                fontSize: "0.8rem",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                margin: 0,
                fontWeight: 800,
                letterSpacing: "0.03em",
              }}
            >
              <History size={15} color="#0d9488" /> HISTORIQUE DES INJECTIONS ({importLogs.length})
            </h3>
          </div>

          {loadingFiles ? (
            <p style={{ color: "#0d9488", fontSize: "0.8rem", margin: 0, fontWeight: 600 }}>
              Chargement de l&apos;historique…
            </p>
          ) : importLogs.length > 0 ? (
            <ul
              style={{
                margin: 0,
                padding: 0,
                listStyle: "none",
                maxHeight: "175px",
                overflowY: "auto",
              }}
              className="tissue-scroll"
            >
              {importLogs.map((log) => (
                <li
                  key={log.id}
                  style={{
                    padding: "9px 11px",
                    marginBottom: "6px",
                    borderRadius: "11px",
                    backgroundColor: "#fafcfb",
                    border: `1px solid ${
                      log.status === "ERROR"
                        ? "rgba(244, 63, 94, 0.3)"
                        : log.status === "DUPLICATE_ONLY"
                        ? "rgba(245, 158, 11, 0.28)"
                        : "rgba(15, 30, 61, 0.07)"
                    }`,
                    display: "flex",
                    flexDirection: "column",
                    gap: "4px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      gap: "8px",
                    }}
                  >
                    <span
                      style={{
                        color: "#0f1e3d",
                        fontFamily: "var(--k-font-mono)",
                        fontSize: "0.78rem",
                        fontWeight: 700,
                        overflow: "hidden",
                        textOverflow: "ellipsis",
                        whiteSpace: "nowrap",
                      }}
                    >
                      {log.filename}
                    </span>
                    {renderStatusBadge(log.status)}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      flexWrap: "wrap",
                      gap: "6px",
                      fontSize: "0.72rem",
                      color: "#64748b",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        gap: "8px",
                        flexWrap: "wrap",
                        alignItems: "center",
                      }}
                    >
                      {log.status === "ERROR" ? (
                        <span style={{ color: "#be123c", fontWeight: 600 }}>
                          {log.errorMessage}
                        </span>
                      ) : (
                        <>
                          <span>
                            Lues: <strong style={{ color: "#0f1e3d" }}>{log.totalRows ?? 0}</strong>
                          </span>
                          <span style={{ color: "#059669" }}>
                            +<strong>{log.insertedRows ?? 0}</strong> new
                          </span>
                          <span style={{ color: "#334155" }}>
                            <strong>{log.duplicateRows ?? 0}</strong> dup
                          </span>
                          {log.routedMonths && (
                            <span
                              style={{
                                backgroundColor: "#ecfdf5",
                                color: "#065f46",
                                border: "1px solid rgba(16, 185, 129, 0.25)",
                                padding: "1px 6px",
                                borderRadius: "8px",
                                fontWeight: 700,
                              }}
                            >
                              → {log.routedMonths}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                    <span style={{ fontFamily: "var(--k-font-mono)", fontSize: "0.7rem" }}>
                      {log.importedAt ? new Date(log.importedAt).toLocaleString() : ""}
                    </span>
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p style={{ fontSize: "0.8rem", margin: 0, color: "#64748b" }}>
              Aucune tentative d&apos;injection enregistrée pour ce cycle.
            </p>
          )}
        </div>

        {/* Integrated Payloads List */}
        <div
          style={{
            padding: "1.05rem 1.15rem",
            background: "#ffffff",
            borderRadius: "16px",
            border: "1px solid rgba(15, 30, 61, 0.08)",
            boxShadow: "0 4px 16px -10px rgba(15, 30, 61, 0.08)",
          }}
        >
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              marginBottom: "8px",
              gap: "10px",
              flexWrap: "wrap",
            }}
          >
            <h3
              style={{
                color: "#0f1e3d",
                fontSize: "0.8rem",
                display: "flex",
                alignItems: "center",
                gap: "8px",
                margin: 0,
                fontWeight: 800,
                letterSpacing: "0.03em",
              }}
            >
              <Terminal size={15} color="#059669" /> FICHIERS ACTIFS EN BASE (
              {importedFiles.length})
            </h3>

            {isOrderModified && (
              <MorphButton
                variant="primary"
                onClick={saveNewOrder}
                disabled={isSavingOrder}
                style={{ padding: "0.38rem 0.85rem", fontSize: "0.74rem" }}
              >
                <Save size={13} /> {isSavingOrder ? "Enregistrement…" : "Enregistrer l'ordre"}
              </MorphButton>
            )}
          </div>

          {loadingFiles ? (
            <p style={{ color: "#059669", fontSize: "0.8rem", margin: 0, fontWeight: 600 }}>
              Lecture des fichiers intégrés…
            </p>
          ) : importedFiles.length > 0 ? (
            <div>
              <p
                style={{
                  color: "#64748b",
                  fontSize: "0.74rem",
                  marginBottom: "8px",
                  marginTop: 0,
                }}
              >
                Glissez les fichiers ci-dessous pour réordonner la séquence de versions :
              </p>
              <ul
                style={{
                  margin: 0,
                  padding: 0,
                  listStyle: "none",
                  maxHeight: "145px",
                  overflowY: "auto",
                }}
                className="tissue-scroll"
              >
                {importedFiles.map((f, idx) => (
                  <li
                    key={f}
                    draggable
                    onDragStart={() => handleDragStartImported(idx)}
                    onDragOver={(e) => handleDragOverImported(e, idx)}
                    onDragEnd={handleDragEndImported}
                    style={{
                      color: "#0f1e3d",
                      fontSize: "0.8rem",
                      padding: "7px 10px",
                      marginBottom: "5px",
                      border:
                        draggedImportedIndex === idx
                          ? "1.5px solid #059669"
                          : "1px solid rgba(15, 30, 61, 0.08)",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      fontFamily: "var(--k-font-mono)",
                      cursor: "grab",
                      backgroundColor:
                        draggedImportedIndex === idx ? "#ecfdf5" : "#fafcfb",
                      borderRadius: "10px",
                      transition: "all 0.15s ease",
                    }}
                  >
                    <div
                      style={{
                        display: "flex",
                        alignItems: "center",
                        gap: "8px",
                        overflow: "hidden",
                      }}
                    >
                      <GripVertical size={14} color="#94a3b8" />
                      <span style={{ color: "#059669", fontWeight: 800 }}>#{idx + 1}</span>
                      <CheckCircle size={14} color="#0d9488" style={{ flexShrink: 0 }} />
                      <span
                        style={{
                          whiteSpace: "nowrap",
                          overflow: "hidden",
                          textOverflow: "ellipsis",
                          fontWeight: 600,
                        }}
                      >
                        {f}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleDeleteImportedFile(f)}
                      style={{
                        background: "none",
                        border: "none",
                        cursor: "pointer",
                        display: "flex",
                        padding: "2px",
                      }}
                      aria-label={`Supprimer ${f}`}
                    >
                      <Trash2 size={15} color="#e11d48" />
                    </button>
                  </li>
                ))}
              </ul>
            </div>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#64748b" }}>
              <ShieldAlert size={15} color="#059669" />
              <p style={{ fontSize: "0.8rem", margin: 0 }}>
                Aucun fichier Tissue stocké pour ce cycle.
              </p>
            </div>
          )}
        </div>
      </div>
    </LuxuryModalPortal>
  );
}
