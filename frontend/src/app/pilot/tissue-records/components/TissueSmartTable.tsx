"use client";

import React, { useMemo, useCallback, useEffect, useRef } from "react";
import gsap from "gsap";
import {
  ChevronLeft,
  ChevronRight,
  Loader2,
  Layers,
  Clock,
  CheckCircle2,
  XCircle,
  AlertCircle,
  Crosshair,
} from "lucide-react";
import TissueSelect from "../TissueSelect";
import styles from "./TissueSmartTable.module.css";

interface TissueSmartTableProps {
  data: any[]; // eslint-disable-line @typescript-eslint/no-explicit-any
  loading: boolean;
  page: number;
  setPage: (p: number) => void;
  pageSize: number;
  setPageSize: (s: number) => void;
  totalPages: number;
  totalItems: number;
  onEpsClick?: (eps: string) => void;
}

const getVersionBadgeStyle = (version: string) => {
  const v = (version || "V1").toUpperCase().trim();
  if (v === "V1") return styles.badgeV1;
  if (v === "V2") return styles.badgeV2;
  if (v === "V3") return styles.badgeV3;
  if (v === "V4") return styles.badgeV4;
  if (v === "V5") return styles.badgeV5;
  return styles.badgeVDef;
};

const pageSizeOptions = [
  { value: 50, label: "50 Rows" },
  { value: 100, label: "100 Rows" },
  { value: 200, label: "200 Rows" },
  { value: 500, label: "500 Rows" },
];

const handleRowPointerMove = (e: React.PointerEvent<HTMLTableRowElement>) => {
  const rect = e.currentTarget.getBoundingClientRect();
  e.currentTarget.style.setProperty("--row-mx", `${e.clientX - rect.left}px`);
};

const TableRow = React.memo(
  ({
    row,
    dynamicColumns,
    getSpecialField,
    getExactValue,
    getStatusBadge,
    onEpsClick,
  }: any) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    const epsValue =
      row.epsReference ||
      row.eps_reference ||
      getSpecialField(row, "eps") ||
      getSpecialField(row, "idintervention") ||
      "UNKNOWN";
    const verValue =
      row.version ||
      row.ver ||
      getSpecialField(row, "version") ||
      getSpecialField(row, "ver") ||
      "V1";
    const statusValue =
      getSpecialField(row, "etat") || getSpecialField(row, "statut") || "-";
    const commentValue =
      getSpecialField(row, "commentaire") ||
      getSpecialField(row, "comment") ||
      "-";

    return (
      <tr
        className={styles.tr}
        data-tissue-row="1"
        onPointerMove={handleRowPointerMove}
      >
        <td className={styles.td}>
          <button
            type="button"
            className={styles.epsInteractive}
            data-cursor="Timeline"
            data-cursor-tone="emerald"
            data-cursor-morph="pill"
            onClick={() => {
              if (onEpsClick) onEpsClick(epsValue);
            }}
          >
            <Crosshair size={13} className={styles.epsIcon} />
            <span className={styles.epsText}>{epsValue}</span>
          </button>
        </td>

        <td className={styles.td}>
          <span
            className={`${styles.badge} ${getVersionBadgeStyle(verValue)}`}
            data-cursor-tone="violet"
          >
            {verValue}
          </span>
        </td>

        <td className={styles.td}>{getStatusBadge(statusValue)}</td>

        <td className={styles.td}>
          <div className={styles.commentaire} title={commentValue}>
            {commentValue}
          </div>
        </td>

        {dynamicColumns.map((col: string) => (
          <td key={col} className={styles.td}>
            {getExactValue(row, col)}
          </td>
        ))}

        <td className={`${styles.td} ${styles.dateCell}`}>
          <Clock size={12} className={styles.clockIcon} />
          {row.importedAt ? new Date(row.importedAt).toLocaleString() : "-"}
        </td>
      </tr>
    );
  }
);

TableRow.displayName = "TissueTableRow";

export default function TissueSmartTable({
  data,
  loading,
  page,
  setPage,
  pageSize,
  setPageSize,
  totalPages,
  totalItems,
  onEpsClick,
}: TissueSmartTableProps) {
  const tbodyRef = useRef<HTMLTableSectionElement>(null);

  // GSAP staggered row entrance whenever page data loads
  useEffect(() => {
    if (loading || !data || data.length === 0 || !tbodyRef.current) return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduce) return;

    const ctx = gsap.context(() => {
      const rows = gsap.utils.toArray<HTMLElement>("tr[data-tissue-row='1']");
      if (rows.length === 0) return;
      gsap.fromTo(
        rows.slice(0, 28),
        { opacity: 0, y: 10 },
        {
          opacity: 1,
          y: 0,
          duration: 0.36,
          stagger: 0.016,
          ease: "power2.out",
          clearProps: "transform",
        }
      );
    }, tbodyRef);

    return () => ctx.revert();
  }, [data, loading, page]);

  const dynamicColumns = useMemo(() => {
    if (!data || data.length === 0) return [];
    const keys = new Set<string>();

    data.forEach((row) => {
      if (row.dynamicData) {
        Object.keys(row.dynamicData).forEach((key) => {
          const lower = key.toLowerCase();
          if (
            lower !== "etat" &&
            lower !== "statut" &&
            lower !== "commentaire" &&
            lower !== "comment" &&
            lower !== "idintervention" &&
            lower !== "eps" &&
            lower !== "version" &&
            lower !== "ver"
          ) {
            keys.add(key);
          }
        });
      }
    });
    return Array.from(keys);
  }, [data]);

  const getExactValue = useCallback((row: any, exactKey: string) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!row.dynamicData) return <span className={styles.emptyDash}>—</span>;
    const val = row.dynamicData[exactKey];
    return val !== null && val !== undefined && val !== "" ? (
      val
    ) : (
      <span className={styles.emptyDash}>—</span>
    );
  }, []);

  const getSpecialField = useCallback((row: any, fieldName: string) => { // eslint-disable-line @typescript-eslint/no-explicit-any
    if (!row.dynamicData) return "";
    for (const key in row.dynamicData) {
      if (key.toLowerCase() === fieldName) return row.dynamicData[key] || "";
    }
    return "";
  }, []);

  const getStatusBadge = useCallback((status: string) => {
    const s = status.toLowerCase();
    if (
      s.includes("ok") ||
      s.includes("succès") ||
      s.includes("réalisé") ||
      s.includes("termine")
    ) {
      return (
        <span
          className={`${styles.badge} ${styles.badgeOk}`}
          data-cursor-tone="emerald"
        >
          <CheckCircle2 size={12} /> {status.toUpperCase() || "OK"}
        </span>
      );
    }
    if (
      s.includes("ko") ||
      s.includes("échec") ||
      s.includes("anomalie") ||
      s.includes("annule")
    ) {
      return (
        <span
          className={`${styles.badge} ${styles.badgeKo}`}
          data-cursor-tone="danger"
        >
          <XCircle size={12} /> {status.toUpperCase() || "KO"}
        </span>
      );
    }
    if (
      s.includes("en cours") ||
      s.includes("planifie") ||
      s.includes("attente") ||
      s.includes("validation")
    ) {
      return (
        <span
          className={`${styles.badge} ${styles.badgeWarn}`}
          data-cursor-tone="amber"
        >
          <AlertCircle size={12} /> {status.toUpperCase() || "PENDING"}
        </span>
      );
    }
    return (
      <span className={`${styles.badge} ${styles.badgeNeutral}`}>
        {status.toUpperCase() || "-"}
      </span>
    );
  }, []);

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <div className={styles.headerTitle}>
          <div className={styles.headerIconBox}>
            <Layers size={18} color="#ffffff" />
          </div>
          <span>Tableau Tissue</span>
        </div>
        <div style={{ display: "flex", gap: "10px", alignItems: "center", flexWrap: "wrap" }}>
          <div className={styles.statusDotWrapper} data-cursor-tone="emerald">
            <div className={styles.dot} />
            <span>Synchro en direct</span>
          </div>
          <div className={styles.totalBadge} data-cursor-tone="teal">
            <span className={styles.badgeHighlight}>
              {(totalItems || 0).toLocaleString("fr-FR")}
            </span>{" "}
            RECORDS
          </div>
        </div>
      </div>

      <div className={styles.scrollWrapper}>
        <table className={styles.table}>
          <thead>
            <tr>
              <th className={styles.th}>EPS</th>
              <th className={styles.th}>VER</th>
              <th className={styles.th}>Statut</th>
              <th className={styles.th}>Commentaire pilote</th>
              {dynamicColumns.map((col) => (
                <th key={col} className={styles.th}>
                  {col}
                </th>
              ))}
              <th className={styles.th}>Date</th>
            </tr>
          </thead>
          <tbody ref={tbodyRef}>
            {loading ? (
              <tr>
                <td colSpan={100} style={{ padding: 0 }}>
                  <div className={styles.loadingContainer}>
                    <div className={styles.loaderWrapper}>
                      <div className={styles.hexCenter} />
                      <Loader2 size={48} className={styles.spinner} />
                    </div>
                    <div className={styles.loadingText}>
                      Chargement des dossiers Tissue…
                    </div>
                  </div>
                </td>
              </tr>
            ) : !data || data.length === 0 ? (
              <tr>
                <td colSpan={100} style={{ padding: 0 }}>
                  <div className={styles.emptyContainer}>
                    <Layers size={48} className={styles.emptyIcon} />
                    <div className={styles.emptyTitle}>
                      Aucun dossier Tissue pour ces filtres
                    </div>
                    <div className={styles.emptySub}>
                      Modifiez les filtres ou importez un nouveau fichier Tissue.
                    </div>
                  </div>
                </td>
              </tr>
            ) : (
              data.map((row, idx) => (
                <TableRow
                  key={row.id || idx}
                  row={row}
                  dynamicColumns={dynamicColumns}
                  getSpecialField={getSpecialField}
                  getExactValue={getExactValue}
                  getStatusBadge={getStatusBadge}
                  onEpsClick={onEpsClick}
                />
              ))
            )}
          </tbody>
        </table>
      </div>

      {!loading && data && data.length > 0 && (
        <div className={styles.pagination}>
          <div style={{ display: "flex", alignItems: "center", gap: "0.75rem" }}>
            <span className={styles.pageLabel}>Lignes par page</span>
            <TissueSelect
              width="136px"
              direction="up"
              variant="emerald"
              value={pageSize}
              options={pageSizeOptions}
              onChange={(val: number) => {
                setPageSize(Number(val));
                setPage(0);
              }}
            />
          </div>

          <div className={styles.pageControls}>
            <button
              type="button"
              className={styles.pageBtn}
              data-cursor-tone="emerald"
              disabled={page === 0}
              onClick={() => setPage(page - 1)}
              aria-label="Page précédente"
            >
              <ChevronLeft size={17} />
            </button>
            <div className={styles.pageTextWrapper}>
              <span className={styles.pageText}>PAGE</span>
              <span className={styles.pageHighlight}>{page + 1}</span>
              <span className={styles.pageText}>
                OF {totalPages === 0 ? 1 : totalPages}
              </span>
            </div>
            <button
              type="button"
              className={styles.pageBtn}
              data-cursor-tone="emerald"
              disabled={page >= totalPages - 1}
              onClick={() => setPage(page + 1)}
              aria-label="Page suivante"
            >
              <ChevronRight size={17} />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
