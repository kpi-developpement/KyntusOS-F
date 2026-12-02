"use client";

import React, { useEffect, useRef, useState } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  Cpu, DownloadCloud, Database, Building2, TramFront, Zap, Rows3, PencilLine, Sparkles, AlertTriangle, RefreshCw,
} from "lucide-react";
import { KxHeader, KxDropzone, KxAlert, KxTable, KxCount } from "@/components/kx";
import styles from "./Parametrage.module.css";

type Grille = "KYNTUS" | "TISSEO";
type Stats = Record<string, string>;

// Grille affichée (même source que le moteur backend : REGLES DE BASES PARAMETRAGE Kyntus - Tisseo)
const GRID: { module: string; rows: { label: string; kyntus: string; tisseo: string; rule: string }[] }[] = [
  {
    module: "INST",
    rows: [
      { label: "Aérien", kyntus: "303 · 306 · 348,45 · 351,9", tisseo: "545,65", rule: "AERIEN" },
      { label: "Façade", kyntus: "273 · 276 · 313,95 · 317,4", tisseo: "477,61", rule: "FACADE" },
      { label: "Chambre", kyntus: "218 · 221 · 250,7 · 254,15", tisseo: "328,22", rule: "CHAMBRE" },
      { label: "Immeuble", kyntus: "108 · 111 · 124,2 · 127,65", tisseo: "187,61", rule: "INTERIEUR" },
      { label: "Déport E3", kyntus: "86 · 89 · 98,9 · 102,35", tisseo: "—", rule: "DEPORT" },
      { label: "PLP E1", kyntus: "67 · 70 · 77,05 · 80,5", tisseo: "93,25", rule: "PLP · EXISTANTE" },
    ],
  },
  {
    module: "MES",
    rows: [
      { label: "Branchement IAD", kyntus: "5", tisseo: "7", rule: "≥ 1 diag" },
      { label: "Branchement IAD TV", kyntus: "10", tisseo: "12", rule: "TV" },
      { label: "MES 1P / + diag", kyntus: "20 / 30", tisseo: "25,3 / 47,3", rule: "≥ 1 diag" },
      { label: "MES 2P / + diag", kyntus: "21 / 31", tisseo: "31,63 / 53,63", rule: "≥ 2 diags" },
      { label: "MES 3P / + diag", kyntus: "24 / 34", tisseo: "37,95 / 59,95", rule: "3 diags" },
    ],
  },
  {
    module: "LOGISTIQUE",
    rows: [{ label: "Par répéteur posé", kyntus: "13", tisseo: "14", rule: "nombreRepeteursPoses" }],
  },
];

const MODULES = ["inst", "mes", "mat", "logistique", "support"] as const;

function parseStats(h: string | null): Stats {
  const out: Stats = {};
  (h || "").split(";").forEach((p) => {
    const [k, v] = p.split("=");
    if (k && v !== undefined) out[k.trim()] = v.trim();
  });
  return out;
}

export default function ParametragePage() {
  const [grille, setGrille] = useState<Grille>("KYNTUS");
  const [isProcessing, setIsProcessing] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [stats, setStats] = useState<Stats | null>(null);
  const [tableData, setTableData] = useState<Record<string, unknown>[]>([]);
  const [tableColumns, setTableColumns] = useState<string[]>([]);
  const [lastBlob, setLastBlob] = useState<Blob | null>(null);
  const [lastName, setLastName] = useState("");
  const [lastFile, setLastFile] = useState<File | null>(null);
  const [elapsed, setElapsed] = useState(0);
  const summaryRef = useRef<HTMLElement>(null);

  // la synthèse arrive sous la zone de dépôt : on l'amène à l'écran
  useEffect(() => {
    if (stats) summaryRef.current?.scrollIntoView({ behavior: "smooth", block: "center" });
  }, [stats]);

  const download = (blob: Blob, name = lastName) => {
    const url = window.URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name || `Resultat_Parametrage_${Date.now()}.xlsx`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    window.URL.revokeObjectURL(url);
  };

  // UPLOAD -> DOWNLOAD -> SYNTHÈSE + APERÇU
  const processFile = async (file: File, grid: Grille = grille) => {
    if (!file) return;
    setIsProcessing(true);
    setErrorMsg("");
    setStats(null);
    setTableData([]);
    setTableColumns([]);
    setLastFile(file);
    const t0 = performance.now();

    const formData = new FormData();
    formData.append("file", file);
    formData.append("typeFacture", grid);

    try {
      const response = await fetch(`/api/parametrage/process`, { method: "POST", body: formData });
      if (!response.ok) {
        const txt = await response.text().catch(() => "");
        let detail = "";
        try { detail = JSON.parse(txt)?.error || ""; } catch { /* texte brut */ }
        throw new Error(detail || "Erreur lors du traitement par le serveur.");
      }

      const blob = await response.blob();
      const disp = response.headers.get("Content-Disposition") || "";
      const name = disp.match(/filename="?([^";]+)"?/)?.[1] || `Resultat_Parametrage_${grid === "TISSEO" ? "Tisseo" : "Kyntus"}.xlsx`;
      setLastBlob(blob);
      setLastName(name);
      setStats(parseStats(response.headers.get("X-Parametrage-Stats")));
      setElapsed((performance.now() - t0) / 1000);
      download(blob, name);

      // Chargé à la demande : xlsx pèse lourd et n'est utile qu'après la génération
      const XLSX = await import("xlsx");
      const workbook = XLSX.read(new Uint8Array(await blob.arrayBuffer()), { type: "array", dense: true });
      const worksheet = workbook.Sheets[workbook.SheetNames[0]];
      const jsonData = XLSX.utils.sheet_to_json<Record<string, unknown>>(worksheet, { defval: "" });
      if (jsonData.length > 0) {
        setTableColumns(Object.keys(jsonData[0]));
        setTableData(jsonData);
      }
    } catch (error: unknown) {
      console.error(error);
      const msg = (error as Error)?.message || "Échec de l'opération.";
      setErrorMsg(/failed to fetch/i.test(msg) ? "Serveur injoignable. Réessayez dans un instant." : msg);
    } finally {
      setIsProcessing(false);
    }
  };

  const n = (k: string) => Number(stats?.[k] || 0);
  const used = (stats?.grille as Grille | undefined) || grille;
  const other: Grille = used === "TISSEO" ? "KYNTUS" : "TISSEO";
  // fichier Tisseo (LOR-) passé en Kyntus, ou l'inverse
  const looksOther = stats && ((used === "KYNTUS" && n("lor") > n("eps")) || (used === "TISSEO" && n("eps") > n("lor")));
  const maxModule = Math.max(1, ...MODULES.map((m) => n(m)));

  return (
    <main className={`kx-page ${styles.page}`}>
      <KxHeader
        icon={Cpu}
        eyebrow="Billing engine"
        title={<>Moteur de <em>paramétrage</em></>}
        subtitle="Importez la feuille « Feuil1 » : les règles de la grille choisie sont appliquées aux lignes à contester, le résultat est téléchargé."
        actions={lastBlob && (
          <button type="button" className="kx-btn kx-btn-ghost" onClick={() => download(lastBlob)}>
            <DownloadCloud size={16} /> Retélécharger
          </button>
        )}
      />

      {/* GRILLE */}
      <section className={styles.top}>
        <div className={styles.switch} role="radiogroup" aria-label="Grille de prix">
          <span className={styles.thumb} data-pos={grille === "TISSEO" ? "2" : "1"} aria-hidden />
          {([
            { id: "KYNTUS", name: "Grille Kyntus", hint: "EPS-… · prix Kyntus", icon: Building2 },
            { id: "TISSEO", name: "Grille Tisseo", hint: "LOR-… · prix Tisseo", icon: TramFront },
          ] as { id: Grille; name: string; hint: string; icon: typeof Building2 }[]).map((g) => {
            const Icon = g.icon;
            return (
              <button
                key={g.id}
                type="button"
                role="radio"
                aria-checked={grille === g.id}
                className={`${styles.option} ${grille === g.id ? styles.optionOn : ""}`}
                onClick={() => setGrille(g.id)}
                disabled={isProcessing}
              >
                <Icon size={18} />
                <span>
                  <b>{g.name}</b>
                  <small>{g.hint}</small>
                </span>
              </button>
            );
          })}
        </div>
        <p className={styles.note}>
          <Sparkles size={14} /> MAT, Support devis et SUPPORT : mêmes règles pour les deux grilles.
        </p>
      </section>

      <section className={styles.grid} aria-label="Montants reconnus">
        {GRID.map((block, bi) => (
          <div key={block.module} className={styles.gridCard} style={{ animationDelay: `${bi * 0.06}s` }}>
            <div className={styles.gridHead}>
              <span className={styles.gridModule}>{block.module}</span>
              <span className={styles.gridCols}>
                <i data-on={grille === "KYNTUS" ? "1" : "0"}>Kyntus</i>
                <i data-on={grille === "TISSEO" ? "1" : "0"}>Tisseo</i>
              </span>
            </div>
            {block.rows.map((r) => (
              <div key={r.label} className={styles.gridRow}>
                <span className={styles.gridLabel}>
                  {r.label}
                  <small>{r.rule}</small>
                </span>
                <span className={styles.gridVal} data-on={grille === "KYNTUS" ? "1" : "0"}>{r.kyntus}</span>
                <span className={styles.gridVal} data-on={grille === "TISSEO" ? "1" : "0"}>{r.tisseo}</span>
              </div>
            ))}
          </div>
        ))}
      </section>

      {errorMsg && <KxAlert tone="bad">{errorMsg}</KxAlert>}

      <KxDropzone
        onFile={(f) => processFile(f)}
        busy={isProcessing}
        title={`Glissez le fichier « Feuil1 » ici · grille ${grille === "TISSEO" ? "Tisseo" : "Kyntus"}`}
        busyTitle="Application des règles…"
        busyHint={`Grille ${grille === "TISSEO" ? "Tisseo" : "Kyntus"} · lecture et écriture en continu`}
      />

      {/* SYNTHÈSE */}
      <AnimatePresence>
        {stats && (
          <motion.section
            ref={summaryRef}
            className={styles.summary}
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={styles.summaryHead}>
              <div>
                <h2>Paramétrage terminé · grille {used === "TISSEO" ? "Tisseo" : "Kyntus"}</h2>
                <p>{lastName} · {elapsed.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s · cellules modifiées en vert, détail dans l&apos;onglet « Synthese »</p>
              </div>
              <button type="button" className="kx-btn" onClick={() => lastBlob && download(lastBlob)}>
                <DownloadCloud size={16} /> Télécharger
              </button>
            </div>

            {looksOther && lastFile && (
              <div className={styles.warn}>
                <AlertTriangle size={16} />
                <span>
                  Ce fichier contient surtout des identifiants <b>{used === "KYNTUS" ? "LOR-" : "EPS-"}</b> : c&apos;est peut-être un fichier{" "}
                  {other === "TISSEO" ? "Tisseo" : "Kyntus"}.
                </span>
                <button
                  type="button"
                  className={styles.warnBtn}
                  onClick={() => { setGrille(other); processFile(lastFile, other); }}
                  disabled={isProcessing}
                >
                  <RefreshCw size={13} /> Relancer en grille {other === "TISSEO" ? "Tisseo" : "Kyntus"}
                </button>
              </div>
            )}
            {!looksOther && n("inconnus") > 0 && (
              <div className={styles.warn}>
                <AlertTriangle size={16} />
                <span>
                  <b>{n("inconnus")}</b> montant(s) INST / MES à contester ne figurent pas dans la grille {used === "TISSEO" ? "Tisseo" : "Kyntus"} : ces lignes n&apos;ont pas été modifiées.
                </span>
              </div>
            )}

            <div className={styles.kpis}>
              <div className={styles.kpi}><Rows3 size={16} /><b><KxCount value={n("lignes")} /></b><small>lignes lues</small></div>
              <div className={styles.kpi}><Zap size={16} /><b><KxCount value={n("contester")} /></b><small>à contester</small></div>
              <div className={styles.kpi} data-tone="ok"><PencilLine size={16} /><b><KxCount value={n("modifiees")} /></b><small>lignes modifiées</small></div>
              <div className={styles.kpi} data-tone="ok"><Sparkles size={16} /><b><KxCount value={n("cellules")} /></b><small>cellules en vert</small></div>
            </div>

            <div className={styles.bars}>
              {MODULES.map((m, i) => (
                <div key={m} className={styles.bar}>
                  <span>{m === "logistique" ? "LOGISTIQUE" : m.toUpperCase()}</span>
                  <i><em style={{ transform: `scaleX(${n(m) / maxModule})`, transitionDelay: `${0.1 + i * 0.06}s` }} /></i>
                  <b>{n(m).toLocaleString("fr-FR")}</b>
                </div>
              ))}
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      {tableData.length > 0 && (
        <KxTable title="Résultat" icon={Database} rows={tableData} columns={tableColumns} />
      )}
    </main>
  );
}
