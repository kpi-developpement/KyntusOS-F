"use client";

import React, { useEffect, useState, useRef, useMemo, useCallback } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion } from "framer-motion";
import gsap from "gsap";
import TissueSmartTable from "./components/TissueSmartTable";
import TissueFileUploadModal from "./ui/TissueFileUploadModal";
import TissueSelect from "./TissueSelect";
import {
  MorphButton,
  MorphCard,
  MorphKpiCard,
  type MorphTone,
} from "./components/TissueMorphPrimitives";
import type { TissueAccentMode } from "./components/TissueThreeCanvas";
import {
  UploadCloud,
  CheckCircle,
  Search,
  X,
  DownloadCloud,
  Calendar,
  Folder,
  ShieldAlert,
  Crosshair,
  Activity,
  AlertTriangle,
  ShieldCheck,
  MessageSquare,
  Layers,
  Users,
  Globe,
  Hexagon,
  Database,
  GitBranch,
} from "lucide-react";

const TissueThreeCanvas = dynamic(() => import("./components/TissueThreeCanvas"), {
  ssr: false,
});

const API_BASE = "";

export default function TissueRecordsPage() {
  const [records, setRecords] = useState<any[]>([]); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [loading, setLoading] = useState(false);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [successMsg, setSuccessMsg] = useState("");

  const [securityLogs, setSecurityLogs] = useState<string[]>([]);
  const [showSecurityLogs, setShowSecurityLogs] = useState(true);
  const [isExporting, setIsExporting] = useState(false);

  const [globalCategory, setGlobalCategory] = useState<string>("RACC");
  const [globalYear, setGlobalYear] = useState<number>(new Date().getFullYear());
  const [globalMonth, setGlobalMonth] = useState<number>(new Date().getMonth() + 1);

  const [page, setPage] = useState(0);
  const [pageSize, setPageSize] = useState(50);
  const [totalPages, setTotalPages] = useState(0);
  const [totalItems, setTotalItems] = useState(0);

  const [serverVersion, setServerVersion] = useState("");
  const [epsInputValue, setEpsInputValue] = useState("");
  const [serverEps, setServerEps] = useState("");
  const [dynamicVersions, setDynamicVersions] = useState<string[]>([]);

  const [isHistoryModalOpen, setIsHistoryModalOpen] = useState(false);
  const [historyEpsInput, setHistoryEpsInput] = useState("");
  const [epsHistoryData, setEpsHistoryData] = useState<any[]>([]); // eslint-disable-line @typescript-eslint/no-explicit-any
  const [loadingHistory, setLoadingHistory] = useState(false);

  const [isTrackModalOpen, setIsTrackModalOpen] = useState(false);
  const [trackEpsList, setTrackEpsList] = useState("");
  const [trackYear, setTrackYear] = useState<string | number>("ALL");
  const [trackMonth, setTrackMonth] = useState<string | number>("ALL");
  const [trackEtat, setTrackEtat] = useState<string>("ALL");
  const [availableEtats, setAvailableEtats] = useState<string[]>([]);
  const [isTrackingGlobal, setIsTrackingGlobal] = useState(false);

  const [isTeamModalOpen, setIsTeamModalOpen] = useState(false);
  const [teamEpsList, setTeamEpsList] = useState("");
  const [teamYear, setTeamYear] = useState<string | number>("ALL");
  const [teamMonth, setTeamMonth] = useState<string | number>("ALL");
  const [isExportingTeam, setIsExportingTeam] = useState(false);

  const [isOmniSearchModalOpen, setIsOmniSearchModalOpen] = useState(false);
  const [omniSearchEpsList, setOmniSearchEpsList] = useState("");
  const [isExportingOmniSearch, setIsExportingOmniSearch] = useState(false);

  const [validationAlerts, setValidationAlerts] = useState<string[]>([]);
  const [commentAlerts, setCommentAlerts] = useState<string[]>([]);
  const [isScanningAlerts, setIsScanningAlerts] = useState(false);
  const [showValidationDetails, setShowValidationDetails] = useState(false);
  const [showCommentDetails, setShowCommentDetails] = useState(false);

  const [isExportingAlerts, setIsExportingAlerts] = useState(false);
  const [isExportingComments, setIsExportingComments] = useState(false);

  const [refreshTrigger, setRefreshTrigger] = useState(0);

  // Live 3D atmosphere state driven by hovered controls
  const [accentMode, setAccentMode] = useState<TissueAccentMode>("emerald");
  const [canvasIntensity, setCanvasIntensity] = useState<number>(1);
  const [searchFocused, setSearchFocused] = useState(false);

  const mainRef = useRef<HTMLElement>(null);

  const formattedMonth = useMemo(
    () => globalMonth.toString().padStart(2, "0"),
    [globalMonth]
  );

  const handleHoverTone = useCallback((tone: MorphTone | null) => {
    if (tone) {
      setAccentMode(tone);
      setCanvasIntensity(1.35);
    } else {
      setAccentMode("emerald");
      setCanvasIntensity(1);
    }
  }, []);

  // GSAP orchestrated page entrance
  useEffect(() => {
    const root = mainRef.current;
    if (!root) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    const ctx = gsap.context(() => {
      gsap.fromTo(
        "[data-tissue-enter='1']",
        { opacity: 0, y: 18 },
        {
          opacity: 1,
          y: 0,
          duration: 0.56,
          stagger: 0.065,
          ease: "power3.out",
          clearProps: "transform",
        }
      );
    }, root);

    return () => ctx.revert();
  }, []);

  // Escape key handler for inline modals
  useEffect(() => {
    const anyOpen =
      isHistoryModalOpen ||
      isTrackModalOpen ||
      isTeamModalOpen ||
      isOmniSearchModalOpen;
    if (!anyOpen) return;

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (isHistoryModalOpen && !loadingHistory) {
        setIsHistoryModalOpen(false);
        setEpsHistoryData([]);
        setHistoryEpsInput("");
      } else if (isTrackModalOpen && !isTrackingGlobal) {
        setIsTrackModalOpen(false);
      } else if (isTeamModalOpen && !isExportingTeam) {
        setIsTeamModalOpen(false);
      } else if (isOmniSearchModalOpen && !isExportingOmniSearch) {
        setIsOmniSearchModalOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [
    isHistoryModalOpen,
    loadingHistory,
    isTrackModalOpen,
    isTrackingGlobal,
    isTeamModalOpen,
    isExportingTeam,
    isOmniSearchModalOpen,
    isExportingOmniSearch,
  ]);

  useEffect(() => {
    const timeoutId = setTimeout(() => {
      setServerEps(epsInputValue);
      setPage(0);
    }, 400);
    return () => clearTimeout(timeoutId);
  }, [epsInputValue]);

  const fetchAlertsData = useCallback(async (cat: string, yr: number, mo: number) => {
    setIsScanningAlerts(true);
    setValidationAlerts([]);
    setCommentAlerts([]);
    setShowValidationDetails(false);
    setShowCommentDetails(false);
    try {
      const [resVal, resCom] = await Promise.all([
        fetch(`${API_BASE}/api/tissue-records/alerts?category=${cat}&year=${yr}&month=${mo}`),
        fetch(`${API_BASE}/api/tissue-records/alerts-comments?category=${cat}&year=${yr}&month=${mo}`),
      ]);
      if (resVal.ok) setValidationAlerts((await resVal.json()) || []);
      if (resCom.ok) setCommentAlerts((await resCom.json()) || []);
    } catch {
      // ignore network error
    } finally {
      setIsScanningAlerts(false);
    }
  }, []);

  useEffect(() => {
    const fetchVersions = async () => {
      try {
        const res = await fetch(
          `${API_BASE}/api/tissue-records/versions?category=${globalCategory}&year=${globalYear}&month=${globalMonth}`
        );
        if (res.ok) setDynamicVersions(await res.json());
      } catch {
        // ignore network error
      }
    };
    setRecords([]);
    setServerVersion("");
    setPage(0);
    fetchVersions();
    fetchAlertsData(globalCategory, globalYear, globalMonth);
  }, [globalCategory, globalYear, globalMonth, fetchAlertsData, refreshTrigger]);

  useEffect(() => {
    const fetchRecords = async () => {
      if (!globalYear || !globalMonth || !globalCategory) return;
      setLoading(true);
      try {
        let url = `${API_BASE}/api/tissue-records/1?category=${globalCategory}&year=${globalYear}&month=${globalMonth}&page=${page}&size=${pageSize}`;
        if (serverVersion) url += `&version=${serverVersion}`;
        if (serverEps) url += `&eps=${serverEps}`;
        const res = await fetch(url);
        if (res.ok) {
          const data = await res.json();
          setRecords(data.content || []);
          setTotalPages(data.totalPages || 0);
          setTotalItems(data.totalItems || 0);
        }
      } catch {
        // ignore network error
      } finally {
        setLoading(false);
      }
    };
    fetchRecords();
  }, [globalCategory, globalYear, globalMonth, page, pageSize, serverVersion, serverEps, refreshTrigger]);

  const handleUploadSuccess = (isTotalSuccess: boolean = true) => {
    setRefreshTrigger((prev) => prev + 1);
    if (isTotalSuccess) {
      setIsModalOpen(false);
      setSuccessMsg("TISSUE MATRIX UPDATED SECURELY!");
      setTimeout(() => setSuccessMsg(""), 5000);
    }
  };

  const handleSecurityAlert = (errors: string[]) => {
    setSecurityLogs((prev) => [...prev, ...errors]);
    setShowSecurityLogs(true);
  };

  const handleClearSecurityLogs = () => setSecurityLogs([]);

  const fetchEpsHistory = async (overrideEps?: string) => {
    const targetEps = (typeof overrideEps === "string" ? overrideEps : historyEpsInput)?.trim();
    if (!targetEps) return;
    setHistoryEpsInput(targetEps);
    setIsHistoryModalOpen(true);
    setLoadingHistory(true);
    setEpsHistoryData([]);
    try {
      const res = await fetch(
        `${API_BASE}/api/tissue-records/history/${targetEps}?category=${globalCategory}&year=${globalYear}&month=${globalMonth}`
      );
      if (res.ok) setEpsHistoryData(await res.json());
    } catch {
      // ignore
    } finally {
      setLoadingHistory(false);
    }
  };

  const handleClearDB = async () => {
    if (
      !window.confirm(
        `CRITICAL OVERRIDE — TISSUE DB\n\nPURGE FOR SECTOR [ ${globalCategory} - ${formattedMonth}/${globalYear} ] ?`
      )
    )
      return;
    try {
      const res = await fetch(
        `${API_BASE}/api/tissue-records/clear?category=${globalCategory}&year=${globalYear}&month=${globalMonth}`,
        { method: "DELETE" }
      );
      if (res.ok) {
        setSuccessMsg("TISSUE SYSTEM: Sector obliterated.");
        setTimeout(() => setSuccessMsg(""), 5000);
        setRefreshTrigger((prev) => prev + 1);
      }
    } catch {
      // ignore
    }
  };

  const handleExport = async () => {
    setIsExporting(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/tissue-records/export/1?category=${globalCategory}&year=${globalYear}&month=${globalMonth}`
      );
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Tissue_Matrix_Export_${globalCategory}_${globalYear}_${formattedMonth}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        setSuccessMsg("TISSUE SYSTEM: Matrix Extracted!");
        setTimeout(() => setSuccessMsg(""), 5000);
      }
    } catch {
      // ignore
    } finally {
      setIsExporting(false);
    }
  };

  const handleExportValidationAlerts = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsExportingAlerts(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/tissue-records/export-alerts?category=${globalCategory}&year=${globalYear}&month=${globalMonth}`
      );
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Tissue_Anomalies_Statut_${globalCategory}_${globalYear}_${formattedMonth}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        setSuccessMsg("TISSUE STATUS ANOMALIES EXTRACTED SUCCESSFULLY!");
        setTimeout(() => setSuccessMsg(""), 5000);
      }
    } catch {
      // ignore
    } finally {
      setIsExportingAlerts(false);
    }
  };

  const handleExportCommentAlerts = async (e: React.MouseEvent) => {
    e.stopPropagation();
    setIsExportingComments(true);
    try {
      const res = await fetch(
        `${API_BASE}/api/tissue-records/export-alerts-comments?category=${globalCategory}&year=${globalYear}&month=${globalMonth}`
      );
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Tissue_Anomalies_Commentaires_${globalCategory}_${globalYear}_${formattedMonth}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        setSuccessMsg("TISSUE COMMENTS ANOMALIES EXTRACTED SUCCESSFULLY!");
        setTimeout(() => setSuccessMsg(""), 5000);
      }
    } catch {
      // ignore
    } finally {
      setIsExportingComments(false);
    }
  };

  useEffect(() => {
    if (isTrackModalOpen) {
      fetch(
        `${API_BASE}/api/tissue-records/etats?category=${globalCategory}&year=${trackYear}&month=${trackMonth}`
      )
        .then((res) => res.json())
        .then((data) => setAvailableEtats(data || []))
        .catch((err) => console.error(err));
    }
  }, [isTrackModalOpen, globalCategory, trackYear, trackMonth]);

  const executeGlobalTrack = async () => {
    const epsArray = trackEpsList
      .split(/[\n,]+/)
      .map((e) => e.trim())
      .filter((e) => e !== "");
    if (epsArray.length === 0 && trackEtat === "ALL") {
      alert("⚠️ ERROR: PROVIDE EPS OR STATUS.");
      return;
    }

    setIsTrackingGlobal(true);
    try {
      const queryParams = new URLSearchParams({
        category: globalCategory,
        year: trackYear.toString(),
        month: trackMonth.toString(),
      });
      if (trackEtat !== "ALL") queryParams.append("etat", trackEtat);

      const res = await fetch(
        `${API_BASE}/api/tissue-records/export-track-global?${queryParams.toString()}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(epsArray),
        }
      );
      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Tissue_Global_Timeline_${globalCategory}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        setSuccessMsg("TISSUE GLOBAL TIMELINE EXTRACTED!");
        setIsTrackModalOpen(false);
        setTrackEpsList("");
        setTrackEtat("ALL");
        setTimeout(() => setSuccessMsg(""), 5000);
      } else {
        alert("❌ CRITICAL ERROR IN EXTRACTION.");
      }
    } catch {
      // ignore
    } finally {
      setIsTrackingGlobal(false);
    }
  };

  const executeTeamExport = async () => {
    const epsArray = teamEpsList
      .split(/[\n,]+/)
      .map((e) => e.trim())
      .filter((e) => e !== "");
    if (epsArray.length === 0) {
      alert("⚠️ ERROR: NO EPS IDENTIFIED IN THE PAYLOAD.");
      return;
    }

    setIsExportingTeam(true);
    try {
      const queryParams = new URLSearchParams({
        category: globalCategory,
        year: teamYear.toString(),
        month: teamMonth.toString(),
      });

      const res = await fetch(
        `${API_BASE}/api/tissue-equipe-export/track?${queryParams.toString()}`,
        {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(epsArray),
        }
      );

      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = `Tissue_Export_Equipe_${globalCategory}.xlsx`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        setSuccessMsg("TISSUE TEAM EXPORT EXTRACTED SUCCESSFULLY!");
        setIsTeamModalOpen(false);
        setTeamEpsList("");
        setTimeout(() => setSuccessMsg(""), 5000);
      } else {
        alert("❌ CRITICAL ERROR IN TEAM EXTRACTION.");
      }
    } catch {
      // ignore
    } finally {
      setIsExportingTeam(false);
    }
  };

  const executeOmniSearchExport = async () => {
    const epsArray = omniSearchEpsList
      .split(/[\n,]+/)
      .map((e) => e.trim())
      .filter((e) => e !== "");
    if (epsArray.length === 0) {
      alert("⚠️ ERROR: NO EPS IDENTIFIED IN THE PAYLOAD.");
      return;
    }

    setIsExportingOmniSearch(true);
    try {
      const res = await fetch(`${API_BASE}/api/tissue-records/export-global-search`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(epsArray),
      });

      if (res.ok) {
        const blob = await res.blob();
        const url = window.URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = "Tissue_Global_Omni_Search_Extract.xlsx";
        document.body.appendChild(a);
        a.click();
        a.remove();
        window.URL.revokeObjectURL(url);
        setSuccessMsg("TISSUE OMNI SEARCH EXTRACTED SUCCESSFULLY!");
        setIsOmniSearchModalOpen(false);
        setOmniSearchEpsList("");
        setTimeout(() => setSuccessMsg(""), 5000);
      } else {
        alert("❌ CRITICAL ERROR IN OMNI EXTRACTION.");
      }
    } catch {
      // ignore
    } finally {
      setIsExportingOmniSearch(false);
    }
  };

  const clearFilters = () => {
    setServerVersion("");
    setEpsInputValue("");
    setPage(0);
  };

  const categoryOptions = useMemo(
    () => [
      { value: "RACC", label: "CAT: RACC" },
      { value: "SAV", label: "CAT: SAV" },
      { value: "FTTH", label: "CAT: FTTH" },
      { value: "AUTRE", label: "CAT: AUTRE" },
      { value: "PRESTA", label: "CAT: PRESTA" },
    ],
    []
  );
  const yearOptions = useMemo(
    () =>
      [2024, 2025, 2026, 2027, 2028, 2029, 2030].map((y) => ({
        value: y,
        label: `${y}`,
      })),
    []
  );
  const monthOptions = useMemo(
    () =>
      Array.from({ length: 12 }, (_, i) => ({
        value: i + 1,
        label: `M-${String(i + 1).padStart(2, "0")}`,
      })),
    []
  );
  const versionOptions = useMemo(
    () => [
      { value: "", label: "Toutes les versions" },
      ...dynamicVersions.map((v) => ({ value: v, label: `${v}` })),
    ],
    [dynamicVersions]
  );

  const trackYearOptions = useMemo(
    () => [{ value: "ALL", label: "All Years" }, ...yearOptions],
    [yearOptions]
  );
  const trackMonthOptions = useMemo(
    () => [{ value: "ALL", label: "All Months" }, ...monthOptions],
    [monthOptions]
  );
  const etatOptions = useMemo(
    () => [
      { value: "ALL", label: "All Statuses" },
      ...availableEtats.map((e) => ({ value: e, label: e.toUpperCase() })),
    ],
    [availableEtats]
  );

  return (
    <main
      ref={mainRef}
      style={{
        padding: "1.75rem 2rem 3rem",
        minHeight: "100%",
        position: "relative",
        color: "#0f1e3d",
        fontFamily: "var(--k-font-display)",
      }}
    >
      {/* Dedicated Three.js Bio-Crystal & Particle Field Stage */}
      <TissueThreeCanvas accentMode={accentMode} intensity={canvasIntensity} />

      <style>{`
        .tissue-input-modern {
          background-color: #f8fcfa;
          border: 1.5px solid rgba(16, 185, 129, 0.28);
          color: #0f1e3d;
          padding: 0.56rem 2.25rem 0.56rem 2.4rem;
          border-radius: 12px;
          font-family: var(--k-font-display);
          font-size: 0.87rem;
          font-weight: 550;
          outline: none;
          width: 100%;
          transition:
            background-color 0.22s ease,
            border-color 0.22s ease,
            border-radius 0.28s cubic-bezier(0.22, 1, 0.36, 1),
            box-shadow 0.24s ease;
        }
        .tissue-input-modern::placeholder { color: #64748b; }
        .tissue-input-modern:hover {
          background-color: #ffffff;
          border-color: rgba(16, 185, 129, 0.58);
          box-shadow: 0 4px 14px -6px rgba(5, 150, 105, 0.26);
        }
        .tissue-input-modern:focus {
          background-color: #ffffff;
          border-color: #059669;
          border-radius: 15px;
          box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.16), 0 8px 20px -8px rgba(5, 150, 105, 0.24);
        }

        .tissue-modal-input {
          background-color: #f8fcfa;
          border: 1.5px solid rgba(16, 185, 129, 0.3);
          color: #0f1e3d;
          padding: 0.62rem 0.9rem;
          border-radius: 12px;
          font-family: var(--k-font-display);
          font-size: 0.88rem;
          font-weight: 550;
          outline: none;
          transition: all 0.22s ease;
        }
        .tissue-modal-input:focus {
          background-color: #ffffff;
          border-color: #059669;
          box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.16);
        }

        .tissue-textarea {
          background-color: #f8fcfa;
          border: 1.5px solid rgba(16, 185, 129, 0.28);
          color: #0f1e3d;
          padding: 0.9rem 1rem;
          border-radius: 14px;
          font-family: var(--k-font-mono);
          font-size: 0.85rem;
          line-height: 1.55;
          outline: none;
          resize: vertical;
          width: 100%;
          transition: all 0.22s ease;
        }
        .tissue-textarea:hover {
          background-color: #ffffff;
          border-color: rgba(16, 185, 129, 0.52);
        }
        .tissue-textarea:focus {
          background-color: #ffffff;
          border-color: #059669;
          box-shadow: 0 0 0 4px rgba(16, 185, 129, 0.16);
        }

        .tissue-scroll::-webkit-scrollbar { width: 6px; height: 6px; }
        .tissue-scroll::-webkit-scrollbar-track { background-color: #f0fdf8; border-radius: 10px; }
        .tissue-scroll::-webkit-scrollbar-thumb { background-color: rgba(16, 185, 129, 0.34); border-radius: 10px; }
        .tissue-scroll::-webkit-scrollbar-thumb:hover { background-color: #059669; }

        .tissue-eps-chip-danger {
          background: #ffe4e6;
          border: 1px solid rgba(244, 63, 94, 0.38);
          padding: 4px 11px;
          border-radius: 999px;
          font-size: 0.77rem;
          font-family: var(--k-font-mono);
          font-weight: 700;
          color: #be123c;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        .tissue-eps-chip-danger:hover {
          background: linear-gradient(135deg, #e11d48 0%, #f43f5e 100%);
          color: #ffffff;
          border-color: transparent;
          transform: translateY(-2px) scale(1.06);
          box-shadow: 0 6px 14px -3px rgba(225, 29, 72, 0.45);
        }

        .tissue-eps-chip-amber {
          background: #fef3c7;
          border: 1px solid rgba(245, 158, 11, 0.42);
          padding: 4px 11px;
          border-radius: 999px;
          font-size: 0.77rem;
          font-family: var(--k-font-mono);
          font-weight: 700;
          color: #92400e;
          cursor: pointer;
          transition: all 0.2s cubic-bezier(0.34, 1.56, 0.64, 1);
        }
        .tissue-eps-chip-amber:hover {
          background: linear-gradient(135deg, #d97706 0%, #f59e0b 100%);
          color: #ffffff;
          border-color: transparent;
          transform: translateY(-2px) scale(1.06);
          box-shadow: 0 6px 14px -3px rgba(217, 119, 6, 0.45);
        }

        .tissue-timeline-card {
          margin-bottom: 1.15rem;
          position: relative;
          padding: 1.1rem 1.25rem;
          border-radius: 14px;
          transition: all 0.26s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .tissue-timeline-card:hover {
          transform: translateX(6px);
          box-shadow: 0 12px 28px -12px rgba(5, 150, 105, 0.28);
          border-color: #059669 !important;
        }

        .tissue-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
          margin-bottom: 1.15rem;
        }
        @media (max-width: 1120px) {
          .tissue-kpi-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        @media (max-width: 600px) {
          .tissue-kpi-grid {
            grid-template-columns: 1fr;
          }
        }

        @keyframes pulse-subtle {
          0%, 100% { opacity: 1; }
          50% { opacity: 0.45; }
        }
      `}</style>

      <div style={{ position: "relative", zIndex: 10, maxWidth: "1480px", margin: "0 auto" }}>
        {/* SECURITY BREACH LOGS */}
        <AnimatePresence>
          {securityLogs.length > 0 && showSecurityLogs && (
            <motion.div
              key="security-logs-open"
              initial={{ opacity: 0, y: -12, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -10, scale: 0.98 }}
              transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
              style={{
                backgroundColor: "#ffffff",
                border: "1.5px solid rgba(244, 63, 94, 0.38)",
                borderLeft: "5px solid #e11d48",
                borderRadius: "16px",
                padding: "1.15rem 1.4rem",
                marginBottom: "1.15rem",
                boxShadow: "0 14px 32px -10px rgba(225, 29, 72, 0.16)",
              }}
            >
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "10px",
                  flexWrap: "wrap",
                  gap: "10px",
                }}
              >
                <h2
                  style={{
                    color: "#be123c",
                    margin: 0,
                    fontSize: "0.94rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "8px",
                    fontWeight: 800,
                    letterSpacing: "0.02em",
                  }}
                >
                  <ShieldAlert size={20} /> TISSUE SECURITY BREACH LOGS ({securityLogs.length})
                </h2>
                <div style={{ display: "flex", gap: "8px" }}>
                  <MorphButton
                    variant="ghost"
                    onClick={() => setShowSecurityLogs(false)}
                    style={{ padding: "0.35rem 0.8rem", fontSize: "0.75rem" }}
                  >
                    Minimize
                  </MorphButton>
                  <MorphButton
                    variant="danger"
                    onClick={handleClearSecurityLogs}
                    style={{ padding: "0.35rem 0.8rem", fontSize: "0.75rem" }}
                  >
                    Clear Logs
                  </MorphButton>
                </div>
              </div>
              <ul
                className="tissue-scroll"
                style={{
                  margin: 0,
                  paddingLeft: "18px",
                  color: "#0f1e3d",
                  fontFamily: "var(--k-font-mono)",
                  fontSize: "0.82rem",
                  maxHeight: "115px",
                  overflowY: "auto",
                }}
              >
                {securityLogs.map((err, i) => (
                  <li
                    key={i}
                    style={{
                      marginBottom: "6px",
                      paddingBottom: "6px",
                      borderBottom: "1px dashed rgba(244, 63, 94, 0.25)",
                    }}
                  >
                    {err}
                  </li>
                ))}
              </ul>
            </motion.div>
          )}
        </AnimatePresence>

        {securityLogs.length > 0 && !showSecurityLogs && (
          <div style={{ marginBottom: "1.15rem" }}>
            <MorphButton
              variant="danger"
              onClick={() => setShowSecurityLogs(true)}
              style={{ width: "100%", padding: "0.78rem" }}
            >
              <ShieldAlert size={16} />
              {securityLogs.length} TISSUE SECURITY BREACHES DETECTED — CLICK TO EXPAND
            </MorphButton>
          </div>
        )}

        {/* TOP ENTERPRISE NAVIGATION HEADER */}
        <div data-tissue-enter="1" style={{ marginBottom: "1rem" }}>
          <MorphCard tone="emerald" style={{ overflow: "hidden" }} onHoverTone={handleHoverTone}>
            <div
              style={{
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                height: "3px",
                background: "linear-gradient(90deg, #059669 0%, #14b8a6 48%, #0ea5e9 100%)",
              }}
            />
            <header
              style={{
                padding: "1.15rem 1.55rem",
                display: "flex",
                justifyContent: "space-between",
                alignItems: "center",
                flexWrap: "wrap",
                gap: "16px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "15px" }}>
                <motion.div
                  whileHover={{ rotate: 180, scale: 1.12 }}
                  whileTap={{ scale: 0.94 }}
                  transition={{ type: "spring", stiffness: 280, damping: 18 }}
                  data-cursor="Tissue"
                  data-cursor-tone="emerald"
                  data-cursor-morph="reticle"
                  style={{
                    width: "50px",
                    height: "50px",
                    borderRadius: "15px",
                    background: "linear-gradient(135deg, #059669 0%, #0d9488 100%)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    boxShadow:
                      "0 10px 24px -6px rgba(5, 150, 105, 0.48), inset 0 1px 1px rgba(255, 255, 255, 0.32)",
                    cursor: "pointer",
                  }}
                >
                  <Hexagon size={25} color="#ffffff" strokeWidth={2.2} />
                </motion.div>
                <div>
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      flexWrap: "wrap",
                    }}
                  >
                    <h1
                      style={{
                        color: "var(--k-navy)",
                        margin: 0,
                        fontSize: "1.72rem",
                        fontWeight: 700,
                        letterSpacing: "-0.04em",
                      }}
                    >
                      Tissue{" "}
                      <em className="kx-serif" style={{ color: "#059669" }}>
                        records
                      </em>
                    </h1>
                    <span
                      style={{
                        backgroundColor: "#d1fae5",
                        color: "#065f46",
                        border: "1px solid rgba(16, 185, 129, 0.4)",
                        fontSize: "0.68rem",
                        fontWeight: 800,
                        padding: "3px 10px",
                        borderRadius: "999px",
                        letterSpacing: "0.06em",
                      }}
                    >
                      LIVE 3D
                    </span>
                  </div>
                  <div
                    style={{
                      color: "#475569",
                      fontSize: "0.78rem",
                      fontWeight: 550,
                      marginTop: "3px",
                      display: "flex",
                      alignItems: "center",
                      gap: "7px",
                    }}
                  >
                    <span
                      style={{
                        width: "7px",
                        height: "7px",
                        borderRadius: "50%",
                        backgroundColor: "#10b981",
                        display: "inline-block",
                        boxShadow: "0 0 0 3px rgba(16, 185, 129, 0.18)",
                        animation: "pulse-subtle 2s infinite",
                      }}
                    />
                    Dossiers Tissue, versions et historique
                  </div>
                </div>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: "8px",
                  flexWrap: "wrap",
                  alignItems: "center",
                }}
              >
                <MorphButton
                  variant="danger"
                  cursorLabel="Purge"
                  onHoverTone={handleHoverTone}
                  onClick={handleClearDB}
                >
                  <ShieldAlert size={15} /> Vider la base
                </MorphButton>

                <MorphButton
                  variant="emerald"
                  cursorLabel="Excel"
                  onHoverTone={handleHoverTone}
                  onClick={handleExport}
                  disabled={isExporting}
                >
                  <DownloadCloud size={15} /> {isExporting ? "Exporting…" : "Extract Excel"}
                </MorphButton>

                <MorphButton
                  variant="emerald"
                  cursorLabel="Suivi"
                  onHoverTone={handleHoverTone}
                  onClick={() => setIsTrackModalOpen(true)}
                >
                  <Crosshair size={15} /> Suivi global
                </MorphButton>

                <MorphButton
                  variant="emerald"
                  cursorLabel="Équipe"
                  onHoverTone={handleHoverTone}
                  onClick={() => setIsTeamModalOpen(true)}
                >
                  <Users size={15} /> Export équipe
                </MorphButton>

                <MorphButton
                  variant="teal"
                  cursorLabel="Omni"
                  onHoverTone={handleHoverTone}
                  onClick={() => setIsOmniSearchModalOpen(true)}
                >
                  <Globe size={15} /> Recherche globale
                </MorphButton>

                <MorphButton
                  variant="primary"
                  cursorLabel="Upload"
                  onHoverTone={handleHoverTone}
                  onClick={() => setIsModalOpen(true)}
                >
                  <UploadCloud size={15} /> Importer
                </MorphButton>
              </div>
            </header>
          </MorphCard>
        </div>

        {/* FILTER & SEARCH CONTROL DECK */}
        <div
          data-tissue-enter="1"
          style={{
            display: "flex",
            gap: "12px",
            marginBottom: "1.15rem",
            alignItems: "stretch",
            flexWrap: "wrap",
          }}
        >
          <MorphCard
            tone="teal"
            tiltMax={0}
            onHoverTone={handleHoverTone}
            style={{ position: "relative", zIndex: 25 }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "0.75rem 1.15rem",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  color: "#059669",
                  fontWeight: 750,
                  fontSize: "0.78rem",
                }}
              >
                <Folder size={17} />
                <span>Secteur</span>
              </div>
              <TissueSelect
                width="140px"
                value={globalCategory}
                options={categoryOptions}
                onChange={(val: string) => setGlobalCategory(val)}
                variant="emerald"
              />

              <div
                style={{
                  width: "1px",
                  height: "24px",
                  backgroundColor: "rgba(16, 185, 129, 0.24)",
                  margin: "0 4px",
                }}
              />

              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: "6px",
                  color: "#0d9488",
                  fontWeight: 750,
                  fontSize: "0.78rem",
                }}
              >
                <Calendar size={17} />
                <span>Période</span>
              </div>
              <TissueSelect
                width="102px"
                value={globalYear}
                options={yearOptions}
                onChange={setGlobalYear}
                variant="teal"
              />
              <TissueSelect
                width="102px"
                value={globalMonth}
                options={monthOptions}
                onChange={setGlobalMonth}
                variant="teal"
              />
            </div>
          </MorphCard>

          <MorphCard
            tone="emerald"
            tiltMax={0}
            onHoverTone={handleHoverTone}
            style={{ flex: 1, minWidth: "300px", position: "relative", zIndex: 20 }}
          >
            <div
              style={{
                display: "flex",
                gap: "10px",
                padding: "0.75rem 1.15rem",
                alignItems: "center",
                flexWrap: "wrap",
              }}
            >
              <div
                style={{
                  position: "relative",
                  flex: 1,
                  minWidth: "180px",
                  display: "flex",
                  alignItems: "center",
                }}
              >
                <Search
                  size={17}
                  color={searchFocused ? "#059669" : "#10b981"}
                  style={{
                    position: "absolute",
                    left: "13px",
                    pointerEvents: "none",
                    transform: searchFocused ? "scale(1.12)" : "scale(1)",
                    transition: "transform 0.2s ease, color 0.2s ease",
                  }}
                />
                <input
                  type="text"
                  placeholder="Rechercher une référence EPS…"
                  value={epsInputValue}
                  onChange={(e) => setEpsInputValue(e.target.value)}
                  onFocus={() => setSearchFocused(true)}
                  onBlur={() => setSearchFocused(false)}
                  data-cursor-tone="emerald"
                  className="tissue-input-modern"
                />
                {epsInputValue && (
                  <button
                    type="button"
                    onClick={() => setEpsInputValue("")}
                    aria-label="Effacer la recherche EPS"
                    style={{
                      position: "absolute",
                      right: "10px",
                      background: "#d1fae5",
                      border: "none",
                      borderRadius: "50%",
                      width: "22px",
                      height: "22px",
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      cursor: "pointer",
                      color: "#065f46",
                    }}
                  >
                    <X size={13} />
                  </button>
                )}
              </div>

              <TissueSelect
                width="176px"
                value={serverVersion}
                options={versionOptions}
                onChange={(val: string) => {
                  setServerVersion(val);
                  setPage(0);
                }}
                variant="emerald"
              />

              {(serverVersion || epsInputValue) && (
                <MorphButton
                  variant="danger"
                  onClick={clearFilters}
                  style={{ padding: "0.52rem 0.85rem", fontSize: "0.76rem" }}
                >
                  <X size={14} /> Reset
                </MorphButton>
              )}
            </div>
          </MorphCard>
        </div>

        {/* LIVE TELEMETRY KPI STRIP — full gradient skin inversion on hover */}
        <div data-tissue-enter="1" className="tissue-kpi-grid">
          <MorphKpiCard
            icon={Database}
            label="Dossiers actifs"
            value={totalItems}
            sub={
              loading
                ? "Synchronisation…"
                : `${records.length} lignes affichées (page ${page + 1})`
            }
            tone="emerald"
            cursorLabel="Matrix"
            onHoverTone={handleHoverTone}
          />
          <MorphKpiCard
            icon={GitBranch}
            label="Secteur & Période"
            value={`${globalCategory} · M-${formattedMonth}`}
            formatNumber={false}
            sub={`Année ${globalYear} · ${dynamicVersions.length} version${
              dynamicVersions.length > 1 ? "s" : ""
            }`}
            tone="teal"
            cursorLabel="Cycle"
            onHoverTone={handleHoverTone}
          />
          <MorphKpiCard
            icon={validationAlerts.length > 0 ? AlertTriangle : ShieldCheck}
            label="Alertes statut"
            value={isScanningAlerts ? "…" : validationAlerts.length}
            sub={
              isScanningAlerts
                ? "Analyse en cours…"
                : validationAlerts.length > 0
                ? "EPS bloqués — cliquer pour détails"
                : "Aucune anomalie de statut"
            }
            tone={validationAlerts.length > 0 ? "danger" : "emerald"}
            cursorLabel={validationAlerts.length > 0 ? "Inspecter" : undefined}
            onHoverTone={handleHoverTone}
            onClick={
              validationAlerts.length > 0
                ? () => setShowValidationDetails((v) => !v)
                : undefined
            }
          />
          <MorphKpiCard
            icon={MessageSquare}
            label="Audit commentaires"
            value={isScanningAlerts ? "…" : commentAlerts.length}
            sub={
              isScanningAlerts
                ? "Analyse en cours…"
                : commentAlerts.length > 0
                ? "Doublons détectés — cliquer"
                : "Commentaires intègres"
            }
            tone={commentAlerts.length > 0 ? "amber" : "teal"}
            cursorLabel={commentAlerts.length > 0 ? "Inspecter" : undefined}
            onHoverTone={handleHoverTone}
            onClick={
              commentAlerts.length > 0
                ? () => setShowCommentDetails((v) => !v)
                : undefined
            }
          />
        </div>

        {/* ALERTS & DIAGNOSTICS SECTION */}
        <AnimatePresence mode="wait">
          {isScanningAlerts ? (
            <motion.div
              key="alerts-scanning"
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.22 }}
              style={{
                marginBottom: "1.15rem",
                padding: "0.9rem 1.25rem",
                background: "#ecfdf5",
                border: "1px solid rgba(16, 185, 129, 0.3)",
                borderRadius: "14px",
                display: "flex",
                alignItems: "center",
                gap: "12px",
              }}
            >
              <Activity
                size={20}
                color="#059669"
                style={{ animation: "pulse-subtle 1.2s infinite" }}
              />
              <span style={{ color: "#065f46", fontSize: "0.85rem", fontWeight: 650 }}>
                Scanning active Tissue matrix for status and comment anomalies…
              </span>
            </motion.div>
          ) : (
            <motion.div key="alerts-loaded" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
              {validationAlerts.length > 0 && (
                <motion.div
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => setShowValidationDetails(!showValidationDetails)}
                  onMouseEnter={() => handleHoverTone("danger")}
                  onMouseLeave={() => handleHoverTone(null)}
                  style={{
                    marginBottom: "1rem",
                    cursor: "pointer",
                    backgroundColor: "#ffffff",
                    border: "1.5px solid rgba(244, 63, 94, 0.36)",
                    borderLeft: "5px solid #e11d48",
                    padding: "1rem 1.25rem",
                    borderRadius: "16px",
                    boxShadow: "0 10px 26px -10px rgba(225, 29, 72, 0.16)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "10px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <div
                        style={{
                          backgroundColor: "#ffe4e6",
                          padding: "8px",
                          borderRadius: "11px",
                          border: "1px solid rgba(244, 63, 94, 0.3)",
                        }}
                      >
                        <AlertTriangle size={22} color="#e11d48" />
                      </div>
                      <div>
                        <h3
                          style={{
                            margin: 0,
                            fontSize: "0.95rem",
                            fontWeight: 800,
                            color: "#9f1239",
                          }}
                        >
                          CRITICAL TISSUE STATUS ALERT
                        </h3>
                        <p
                          style={{
                            margin: "2px 0 0 0",
                            fontSize: "0.82rem",
                            fontWeight: 550,
                            color: "#be123c",
                          }}
                        >
                          <strong>{validationAlerts.length} EPS</strong> stuck in
                          &quot;EN_ATTENTE_VALIDATION&quot;.
                        </p>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                      <MorphButton
                        variant="danger"
                        onClick={handleExportValidationAlerts}
                        disabled={isExportingAlerts}
                      >
                        <DownloadCloud size={15} />{" "}
                        {isExportingAlerts ? "Extracting…" : "Export Logs"}
                      </MorphButton>
                      <span
                        style={{
                          fontSize: "0.75rem",
                          color: "#be123c",
                          backgroundColor: "#fff1f2",
                          border: "1px solid rgba(244, 63, 94, 0.32)",
                          padding: "0.45rem 0.85rem",
                          fontWeight: 700,
                          borderRadius: "999px",
                        }}
                      >
                        {showValidationDetails ? "Hide Targets" : "View Targets"}
                      </span>
                    </div>
                  </div>
                  <AnimatePresence>
                    {showValidationDetails && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        style={{
                          overflow: "hidden",
                          marginTop: "12px",
                          paddingTop: "12px",
                          borderTop: "1px solid rgba(244, 63, 94, 0.2)",
                        }}
                      >
                        <div
                          className="tissue-scroll"
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "6px",
                            maxHeight: "145px",
                            overflowY: "auto",
                            padding: "4px 2px",
                          }}
                        >
                          {validationAlerts.map((eps, idx) => (
                            <span
                              key={idx}
                              className="tissue-eps-chip-danger"
                              data-cursor="Filtrer"
                              data-cursor-tone="danger"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEpsInputValue(eps);
                              }}
                            >
                              {eps}
                            </span>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}

              {commentAlerts.length > 0 && (
                <motion.div
                  layout
                  initial={{ opacity: 0, y: 10 }}
                  animate={{ opacity: 1, y: 0 }}
                  onClick={() => setShowCommentDetails(!showCommentDetails)}
                  onMouseEnter={() => handleHoverTone("amber")}
                  onMouseLeave={() => handleHoverTone(null)}
                  style={{
                    marginBottom: "1rem",
                    cursor: "pointer",
                    backgroundColor: "#ffffff",
                    border: "1.5px solid rgba(245, 158, 11, 0.38)",
                    borderLeft: "5px solid #d97706",
                    padding: "1rem 1.25rem",
                    borderRadius: "16px",
                    boxShadow: "0 10px 26px -10px rgba(217, 119, 6, 0.16)",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "space-between",
                      flexWrap: "wrap",
                      gap: "10px",
                    }}
                  >
                    <div style={{ display: "flex", alignItems: "center", gap: "12px" }}>
                      <div
                        style={{
                          backgroundColor: "#fef3c7",
                          padding: "8px",
                          borderRadius: "11px",
                          border: "1px solid rgba(245, 158, 11, 0.34)",
                        }}
                      >
                        <MessageSquare size={22} color="#d97706" />
                      </div>
                      <div>
                        <h3
                          style={{
                            margin: 0,
                            fontSize: "0.95rem",
                            fontWeight: 800,
                            color: "#0f1e3d",
                          }}
                        >
                          STALE TISSUE COMMENTS DETECTED
                        </h3>
                        <p
                          style={{
                            margin: "2px 0 0 0",
                            fontSize: "0.82rem",
                            fontWeight: 550,
                            color: "#92400e",
                          }}
                        >
                          <strong>{commentAlerts.length} EPS</strong> have duplicated or
                          unchanged pilot comments across versions.
                        </p>
                      </div>
                    </div>
                    <div style={{ display: "flex", gap: "8px", alignItems: "center" }}>
                      <MorphButton
                        variant="amber"
                        onClick={handleExportCommentAlerts}
                        disabled={isExportingComments}
                      >
                        <DownloadCloud size={15} />{" "}
                        {isExportingComments ? "Extracting…" : "Export Logs"}
                      </MorphButton>
                      <span
                        style={{
                          fontSize: "0.75rem",
                          color: "#92400e",
                          backgroundColor: "#fffbeb",
                          border: "1px solid rgba(245, 158, 11, 0.34)",
                          padding: "0.45rem 0.85rem",
                          fontWeight: 700,
                          borderRadius: "999px",
                        }}
                      >
                        {showCommentDetails ? "Hide Targets" : "View Targets"}
                      </span>
                    </div>
                  </div>
                  <AnimatePresence>
                    {showCommentDetails && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: "auto" }}
                        exit={{ opacity: 0, height: 0 }}
                        style={{
                          overflow: "hidden",
                          marginTop: "12px",
                          paddingTop: "12px",
                          borderTop: "1px solid rgba(245, 158, 11, 0.24)",
                        }}
                      >
                        <div
                          className="tissue-scroll"
                          style={{
                            display: "flex",
                            flexWrap: "wrap",
                            gap: "6px",
                            maxHeight: "145px",
                            overflowY: "auto",
                            padding: "4px 2px",
                          }}
                        >
                          {commentAlerts.map((eps, idx) => (
                            <span
                              key={idx}
                              className="tissue-eps-chip-amber"
                              data-cursor="Filtrer"
                              data-cursor-tone="amber"
                              onClick={(e) => {
                                e.stopPropagation();
                                setEpsInputValue(eps);
                              }}
                            >
                              {eps}
                            </span>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </motion.div>
              )}

              {!loading &&
                records.length > 0 &&
                validationAlerts.length === 0 &&
                commentAlerts.length === 0 && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    style={{
                      marginBottom: "1.15rem",
                      padding: "0.85rem 1.25rem",
                      background: "linear-gradient(90deg, #d1fae5 0%, #ecfdf5 60%, #f0fdfa 100%)",
                      border: "1px solid rgba(16, 185, 129, 0.36)",
                      borderLeft: "4px solid #059669",
                      display: "flex",
                      alignItems: "center",
                      gap: "10px",
                      borderRadius: "13px",
                      boxShadow: "0 6px 18px -10px rgba(5, 150, 105, 0.22)",
                    }}
                  >
                    <ShieldCheck size={20} color="#059669" />
                    <span
                      style={{
                        color: "#065f46",
                        fontSize: "0.84rem",
                        fontWeight: 750,
                        letterSpacing: "0.02em",
                      }}
                    >
                      TISSUE SECTOR VERIFIED SECURE — 0 STATUS OR COMMENT ANOMALIES DETECTED
                    </span>
                  </motion.div>
                )}
            </motion.div>
          )}
        </AnimatePresence>

        {/* SUCCESS TOAST BANNER */}
        <AnimatePresence>
          {successMsg && (
            <motion.div
              key="success-toast"
              initial={{ opacity: 0, y: -10, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -8, scale: 0.98 }}
              transition={{ duration: 0.25 }}
              style={{
                marginBottom: "1.15rem",
                color: "#065f46",
                display: "flex",
                alignItems: "center",
                gap: "10px",
                padding: "0.95rem 1.25rem",
                backgroundColor: "#d1fae5",
                border: "1px solid rgba(16, 185, 129, 0.45)",
                borderLeft: "4px solid #059669",
                borderRadius: "13px",
                boxShadow: "0 10px 24px -8px rgba(5, 150, 105, 0.28)",
              }}
            >
              <CheckCircle size={20} color="#059669" />
              <span style={{ fontSize: "0.88rem", fontWeight: 750 }}>{successMsg}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* MAIN TISSUE SMART TABLE */}
        <div data-tissue-enter="1" style={{ position: "relative", zIndex: 10 }}>
          <TissueSmartTable
            data={records}
            loading={loading}
            page={page}
            setPage={setPage}
            pageSize={pageSize}
            setPageSize={setPageSize}
            totalPages={totalPages}
            totalItems={totalItems}
            onEpsClick={(epsId) => fetchEpsHistory(epsId)}
          />
        </div>
      </div>

      {/* UPLOAD MODAL */}
      <TissueFileUploadModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onUploadSuccess={handleUploadSuccess}
        onSecurityAlert={handleSecurityAlert}
        defaultCategory={globalCategory}
        defaultYear={globalYear}
        defaultMonth={globalMonth}
        onFileDeleted={() => {
          setSuccessMsg("Tissue target payload eliminated.");
          setTimeout(() => setSuccessMsg(""), 5000);
          setRefreshTrigger((prev) => prev + 1);
        }}
      />

      {/* MODAL 1: SINGLE EPS VERSION TIMELINE */}
      <AnimatePresence>
        {isHistoryModalOpen && (
          <motion.div
            key="history-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!loadingHistory) {
                setIsHistoryModalOpen(false);
                setEpsHistoryData([]);
                setHistoryEpsInput("");
              }
            }}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(15, 30, 61, 0.45)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              zIndex: 99999,
              padding: "1rem",
            }}
          >
            <motion.div
              key="history-panel"
              initial={{ opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#ffffff",
                border: "1.5px solid rgba(16, 185, 129, 0.34)",
                borderRadius: "22px",
                width: "700px",
                maxWidth: "100%",
                maxHeight: "86vh",
                display: "flex",
                flexDirection: "column",
                boxShadow:
                  "0 34px 70px -16px rgba(15, 30, 61, 0.34), 0 0 32px -10px rgba(16, 185, 129, 0.22)",
                overflow: "hidden",
                position: "relative",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: "4px",
                  background: "linear-gradient(90deg, #059669, #0d9488, #0ea5e9)",
                }}
              />
              <div
                style={{
                  padding: "1.25rem 1.5rem",
                  borderBottom: "1px solid rgba(16, 185, 129, 0.16)",
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  background: "linear-gradient(90deg, #ecfdf5 0%, #ffffff 100%)",
                }}
              >
                <h2
                  style={{
                    color: "#0f1e3d",
                    margin: 0,
                    fontSize: "1.1rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    fontWeight: 800,
                  }}
                >
                  <Crosshair color="#059669" size={22} /> TISSUE EPS VERSION TIMELINE
                </h2>
                <MorphButton
                  variant="danger"
                  onClick={() => {
                    setIsHistoryModalOpen(false);
                    setEpsHistoryData([]);
                    setHistoryEpsInput("");
                  }}
                  style={{ padding: "0.42rem 0.55rem" }}
                  title="Fermer"
                >
                  <X size={18} />
                </MorphButton>
              </div>

              <div
                style={{
                  padding: "1rem 1.5rem",
                  display: "flex",
                  gap: "10px",
                  backgroundColor: "#f8fcfa",
                  borderBottom: "1px solid rgba(16, 185, 129, 0.14)",
                }}
              >
                <input
                  type="text"
                  placeholder="Enter Tissue EPS Reference ID…"
                  value={historyEpsInput}
                  onChange={(e) => setHistoryEpsInput(e.target.value)}
                  onKeyDown={(e) => e.key === "Enter" && fetchEpsHistory()}
                  className="tissue-modal-input"
                  style={{ flex: 1 }}
                  autoFocus
                />
                <MorphButton variant="primary" onClick={() => fetchEpsHistory()}>
                  Scan History
                </MorphButton>
              </div>

              <div
                className="tissue-scroll"
                style={{ padding: "1.75rem", overflowY: "auto", flex: 1 }}
              >
                {loadingHistory && (
                  <div style={{ textAlign: "center", padding: "3rem 0" }}>
                    <Activity
                      size={36}
                      color="#059669"
                      style={{ margin: "0 auto 1rem", animation: "pulse-subtle 1s infinite" }}
                    />
                    <p style={{ color: "#047857", fontSize: "0.9rem", fontWeight: 650 }}>
                      Retrieving Tissue version history…
                    </p>
                  </div>
                )}

                {!loadingHistory && epsHistoryData.length === 0 && historyEpsInput && (
                  <div
                    style={{
                      textAlign: "center",
                      padding: "3rem",
                      border: "1.5px dashed rgba(16, 185, 129, 0.32)",
                      backgroundColor: "#f8fcfa",
                      borderRadius: "14px",
                    }}
                  >
                    <ShieldAlert
                      size={42}
                      color="#64748b"
                      style={{ margin: "0 auto 0.75rem" }}
                    />
                    <p
                      style={{
                        color: "#0f1e3d",
                        fontSize: "1rem",
                        fontWeight: 750,
                        margin: 0,
                      }}
                    >
                      No Tissue Version History Found
                    </p>
                    <p style={{ color: "#475569", fontSize: "0.82rem", marginTop: "4px" }}>
                      Vérifiez la référence EPS ou la période sélectionnée.
                    </p>
                  </div>
                )}

                {!loadingHistory && epsHistoryData.length > 0 && (
                  <div style={{ position: "relative", paddingLeft: "32px", marginLeft: "10px" }}>
                    <div
                      style={{
                        position: "absolute",
                        left: "7px",
                        top: "10px",
                        bottom: "10px",
                        width: "2px",
                        background: "linear-gradient(to bottom, #059669, #0d9488)",
                      }}
                    />
                    {epsHistoryData.map((item, index) => {
                      const isLatest = index === epsHistoryData.length - 1;
                      return (
                        <div
                          key={index}
                          className="tissue-timeline-card"
                          style={{
                            backgroundColor: isLatest ? "#ecfdf5" : "#f8fcfa",
                            border: `1.5px solid ${
                              isLatest
                                ? "rgba(16, 185, 129, 0.45)"
                                : "rgba(16, 185, 129, 0.18)"
                            }`,
                          }}
                        >
                          <div
                            style={{
                              position: "absolute",
                              left: "-31px",
                              top: "20px",
                              width: "14px",
                              height: "14px",
                              borderRadius: "50%",
                              backgroundColor: isLatest ? "#059669" : "#0d9488",
                              border: "3px solid #d1fae5",
                              boxShadow: "0 0 0 2px rgba(16, 185, 129, 0.28)",
                            }}
                          />
                          <div
                            style={{
                              display: "flex",
                              alignItems: "center",
                              justifyContent: "space-between",
                              gap: "12px",
                              marginBottom: "10px",
                              flexWrap: "wrap",
                            }}
                          >
                            <span
                              style={{
                                background: isLatest
                                  ? "linear-gradient(135deg, #059669 0%, #0d9488 100%)"
                                  : "#d1fae5",
                                color: isLatest ? "#ffffff" : "#065f46",
                                padding: "4px 12px",
                                borderRadius: "999px",
                                fontSize: "0.76rem",
                                fontWeight: 800,
                              }}
                            >
                              {item.version} {isLatest ? "• LATEST" : ""}
                            </span>
                            <span
                              style={{
                                color: "#475569",
                                fontSize: "0.78rem",
                                fontFamily: "var(--k-font-mono)",
                                fontWeight: 600,
                              }}
                            >
                              {new Date(item.importedAt).toLocaleString()}
                            </span>
                          </div>
                          <div
                            style={{
                              backgroundColor: "#ffffff",
                              padding: "12px",
                              borderRadius: "10px",
                              color: "#0f1e3d",
                              fontSize: "0.86rem",
                              border: "1px solid rgba(16, 185, 129, 0.18)",
                              borderLeft: `3px solid ${isLatest ? "#059669" : "#64748b"}`,
                            }}
                          >
                            {item.commentaire || (
                              <span style={{ color: "#64748b", fontStyle: "italic" }}>
                                No comment recorded for this version.
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 2: GLOBAL TRACK */}
      <AnimatePresence>
        {isTrackModalOpen && (
          <motion.div
            key="track-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!isTrackingGlobal) setIsTrackModalOpen(false);
            }}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(15, 30, 61, 0.45)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              zIndex: 1050,
              padding: "1rem",
            }}
          >
            <motion.div
              key="track-panel"
              initial={{ opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#ffffff",
                border: "1.5px solid rgba(16, 185, 129, 0.34)",
                borderRadius: "22px",
                width: "720px",
                maxWidth: "100%",
                padding: "2rem",
                boxShadow: "0 34px 70px -16px rgba(15, 30, 61, 0.34)",
                position: "relative",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: "4px",
                  background: "linear-gradient(90deg, #059669, #0d9488, #0ea5e9)",
                }}
              />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "1.25rem",
                  borderBottom: "1px solid rgba(16, 185, 129, 0.16)",
                  paddingBottom: "14px",
                }}
              >
                <h2
                  style={{
                    color: "#0f1e3d",
                    margin: 0,
                    fontSize: "1.2rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    fontWeight: 800,
                  }}
                >
                  <Layers color="#059669" size={24} /> Tissue Suivi global
                </h2>
                <MorphButton
                  variant="danger"
                  onClick={() => setIsTrackModalOpen(false)}
                  disabled={isTrackingGlobal}
                  style={{ padding: "0.42rem 0.55rem" }}
                >
                  <X size={18} />
                </MorphButton>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: "10px",
                  marginBottom: "1.25rem",
                  alignItems: "center",
                  background: "#f8fcfa",
                  padding: "0.85rem 1rem",
                  borderRadius: "13px",
                  border: "1px solid rgba(16, 185, 129, 0.2)",
                  flexWrap: "wrap",
                }}
              >
                <span
                  style={{
                    color: "#065f46",
                    fontSize: "0.8rem",
                    fontWeight: 800,
                    backgroundColor: "#d1fae5",
                    padding: "6px 12px",
                    borderRadius: "999px",
                    border: "1px solid rgba(16, 185, 129, 0.36)",
                  }}
                >
                  SECTOR: {globalCategory}
                </span>
                <TissueSelect
                  width="145px"
                  value={trackYear}
                  options={trackYearOptions}
                  onChange={setTrackYear}
                  variant="emerald"
                />
                <TissueSelect
                  width="145px"
                  value={trackMonth}
                  options={trackMonthOptions}
                  onChange={setTrackMonth}
                  variant="emerald"
                />
                <TissueSelect
                  width="210px"
                  value={trackEtat}
                  options={etatOptions}
                  onChange={setTrackEtat}
                  variant="teal"
                />
              </div>

              <div style={{ marginBottom: "1.5rem" }}>
                <label
                  style={{
                    display: "block",
                    color: "#334155",
                    marginBottom: "8px",
                    fontSize: "0.82rem",
                    fontWeight: 700,
                  }}
                >
                  Tissue EPS Reference List (One per line or comma-separated)
                </label>
                <textarea
                  className="tissue-textarea tissue-scroll"
                  rows={7}
                  placeholder={
                    trackEtat !== "ALL"
                      ? "✅ Status filter active: Leave empty to extract all EPS matching this status, or paste specific EPS IDs."
                      : "EPS-001424\nEPS-001425\nEPS-001426"
                  }
                  value={trackEpsList}
                  onChange={(e) => setTrackEpsList(e.target.value)}
                  disabled={isTrackingGlobal}
                />
              </div>

              <MorphButton
                variant="primary"
                onClick={executeGlobalTrack}
                disabled={
                  isTrackingGlobal ||
                  (trackEpsList.trim() === "" && trackEtat === "ALL")
                }
                style={{ width: "100%", padding: "0.95rem", fontSize: "0.92rem" }}
              >
                <DownloadCloud size={17} />
                {isTrackingGlobal
                  ? "Extracting Tissue Global Timeline…"
                  : "Generate Tissue Global Timeline Excel"}
              </MorphButton>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 3: TEAM EXPORT PROTOCOL */}
      <AnimatePresence>
        {isTeamModalOpen && (
          <motion.div
            key="team-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!isExportingTeam) setIsTeamModalOpen(false);
            }}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(15, 30, 61, 0.45)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              zIndex: 1050,
              padding: "1rem",
            }}
          >
            <motion.div
              key="team-panel"
              initial={{ opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#ffffff",
                border: "1.5px solid rgba(16, 185, 129, 0.34)",
                borderRadius: "22px",
                width: "720px",
                maxWidth: "100%",
                padding: "2rem",
                boxShadow: "0 34px 70px -16px rgba(15, 30, 61, 0.34)",
                position: "relative",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: "4px",
                  background: "linear-gradient(90deg, #059669, #0d9488, #0ea5e9)",
                }}
              />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "1.25rem",
                  borderBottom: "1px solid rgba(16, 185, 129, 0.16)",
                  paddingBottom: "14px",
                }}
              >
                <h2
                  style={{
                    color: "#0f1e3d",
                    margin: 0,
                    fontSize: "1.2rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    fontWeight: 800,
                  }}
                >
                  <Users color="#059669" size={24} /> Tissue Team Export Protocol
                </h2>
                <MorphButton
                  variant="danger"
                  onClick={() => setIsTeamModalOpen(false)}
                  disabled={isExportingTeam}
                  style={{ padding: "0.42rem 0.55rem" }}
                >
                  <X size={18} />
                </MorphButton>
              </div>

              <div
                style={{
                  display: "flex",
                  gap: "10px",
                  marginBottom: "1.25rem",
                  alignItems: "center",
                  background: "#f8fcfa",
                  padding: "0.85rem 1rem",
                  borderRadius: "13px",
                  border: "1px solid rgba(16, 185, 129, 0.2)",
                  flexWrap: "wrap",
                }}
              >
                <span
                  style={{
                    color: "#065f46",
                    fontSize: "0.8rem",
                    fontWeight: 800,
                    backgroundColor: "#d1fae5",
                    padding: "6px 12px",
                    borderRadius: "999px",
                    border: "1px solid rgba(16, 185, 129, 0.36)",
                  }}
                >
                  SECTOR: {globalCategory}
                </span>
                <TissueSelect
                  width="160px"
                  value={teamYear}
                  options={trackYearOptions}
                  onChange={setTeamYear}
                  variant="teal"
                />
                <TissueSelect
                  width="160px"
                  value={teamMonth}
                  options={trackMonthOptions}
                  onChange={setTeamMonth}
                  variant="teal"
                />
              </div>

              <div style={{ marginBottom: "1.5rem" }}>
                <label
                  style={{
                    display: "block",
                    color: "#334155",
                    marginBottom: "8px",
                    fontSize: "0.82rem",
                    fontWeight: 700,
                  }}
                >
                  Tissue Team EPS Payload
                </label>
                <textarea
                  className="tissue-textarea tissue-scroll"
                  rows={7}
                  placeholder={"EPS-001424\nEPS-001425\nEPS-001426"}
                  value={teamEpsList}
                  onChange={(e) => setTeamEpsList(e.target.value)}
                  disabled={isExportingTeam}
                />
              </div>

              <MorphButton
                variant="primary"
                onClick={executeTeamExport}
                disabled={isExportingTeam || teamEpsList.trim() === ""}
                style={{ width: "100%", padding: "0.95rem", fontSize: "0.92rem" }}
              >
                <DownloadCloud size={17} />
                {isExportingTeam
                  ? "Extracting Tissue Team Timelines…"
                  : "Generate Tissue Team Export Excel"}
              </MorphButton>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* MODAL 4: OMNI SEARCH PROTOCOL */}
      <AnimatePresence>
        {isOmniSearchModalOpen && (
          <motion.div
            key="omni-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => {
              if (!isExportingOmniSearch) setIsOmniSearchModalOpen(false);
            }}
            style={{
              position: "fixed",
              inset: 0,
              backgroundColor: "rgba(15, 30, 61, 0.45)",
              display: "flex",
              justifyContent: "center",
              alignItems: "center",
              zIndex: 1050,
              padding: "1rem",
            }}
          >
            <motion.div
              key="omni-panel"
              initial={{ opacity: 0, scale: 0.94, y: 18 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 12 }}
              transition={{ type: "spring", stiffness: 360, damping: 30 }}
              onClick={(e) => e.stopPropagation()}
              style={{
                background: "#ffffff",
                border: "1.5px solid rgba(20, 184, 166, 0.36)",
                borderRadius: "22px",
                width: "720px",
                maxWidth: "100%",
                padding: "2rem",
                boxShadow: "0 34px 70px -16px rgba(15, 30, 61, 0.34)",
                position: "relative",
                overflow: "hidden",
              }}
            >
              <div
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  height: "4px",
                  background: "linear-gradient(90deg, #0d9488, #0ea5e9, #10b981)",
                }}
              />
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  marginBottom: "1.25rem",
                  borderBottom: "1px solid rgba(20, 184, 166, 0.16)",
                  paddingBottom: "14px",
                }}
              >
                <h2
                  style={{
                    color: "#0f1e3d",
                    margin: 0,
                    fontSize: "1.2rem",
                    display: "flex",
                    alignItems: "center",
                    gap: "10px",
                    fontWeight: 800,
                  }}
                >
                  <Globe color="#0d9488" size={24} /> Tissue Recherche globale
                </h2>
                <MorphButton
                  variant="danger"
                  onClick={() => setIsOmniSearchModalOpen(false)}
                  disabled={isExportingOmniSearch}
                  style={{ padding: "0.42rem 0.55rem" }}
                >
                  <X size={18} />
                </MorphButton>
              </div>

              <div
                style={{
                  marginBottom: "1.25rem",
                  background: "#f0fdfa",
                  padding: "0.9rem 1.1rem",
                  borderRadius: "13px",
                  border: "1px solid rgba(20, 184, 166, 0.3)",
                }}
              >
                <p
                  style={{
                    color: "#0f1e3d",
                    margin: 0,
                    fontSize: "0.84rem",
                    lineHeight: 1.5,
                    fontWeight: 550,
                  }}
                >
                  <strong style={{ color: "#0f766e" }}>Recherche globale Tissue :</strong>{" "}
                  This protocol bypasses Category, Year, and Month filters to scan the{" "}
                  <span style={{ textDecoration: "underline", fontWeight: 750 }}>
                    entire Tissue database
                  </span>{" "}
                  and extract every version of the requested EPS IDs.
                </p>
              </div>

              <div style={{ marginBottom: "1.5rem" }}>
                <label
                  style={{
                    display: "block",
                    color: "#334155",
                    marginBottom: "8px",
                    fontSize: "0.82rem",
                    fontWeight: 700,
                  }}
                >
                  Global Tissue EPS Payload
                </label>
                <textarea
                  className="tissue-textarea tissue-scroll"
                  rows={7}
                  placeholder={"EPS-100200\nEPS-100201\nEPS-100202"}
                  value={omniSearchEpsList}
                  onChange={(e) => setOmniSearchEpsList(e.target.value)}
                  disabled={isExportingOmniSearch}
                />
              </div>

              <MorphButton
                variant="primary"
                onClick={executeOmniSearchExport}
                disabled={isExportingOmniSearch || omniSearchEpsList.trim() === ""}
                style={{ width: "100%", padding: "0.95rem", fontSize: "0.92rem" }}
              >
                <Globe size={17} />
                {isExportingOmniSearch
                  ? "Recherche en cours…"
                  : "Lancer la recherche globale"}
              </MorphButton>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </main>
  );
}
