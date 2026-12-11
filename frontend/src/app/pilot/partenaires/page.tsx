"use client";

import React, { useMemo, useRef, useState, useEffect } from "react";
import { motion, AnimatePresence } from "framer-motion";
import {
  FileStack, DownloadCloud, Table2, MousePointerClick, Layers3, CheckCircle2, AlertTriangle, Search,
  ArrowDownWideNarrow, ListOrdered, Rows3, RotateCcw, FileSpreadsheet,
} from "lucide-react";
import { KxHeader, KxDropzone, KxAlert, KxCount } from "@/components/kx";
import styles from "./Partenaires.module.css";

/** [partenaire, nom de la feuille, lignes, total, valeur TCD] */
type SheetRow = [string, string, number, number, number | null];
type Meta = { tcd?: string; source?: string; champ?: string; valeur?: string };
type SortMode = "tcd" | "montant" | "lignes";

const eur = (n: number) => n.toLocaleString("fr-FR", { style: "currency", currency: "EUR", minimumFractionDigits: 2 });

/** Réponse de POST /api/partenaires/split */
type SplitResponse = {
  id: string; fichier: string; tcd: string; source: string; champ: string; valeur: string;
  lignes: number; ignorees: number; ecarts: number; filtres: boolean; ms: number;
  feuilles: { partenaire: string; feuille: string; lignes: number; total: number; tcd: number | null }[];
};

/** Message lisible depuis une réponse d'erreur (JSON du backend ou texte du proxy). */
async function errorText(res: Response) {
  const txt = await res.text().catch(() => "");
  try {
    const j = JSON.parse(txt);
    if (j?.error) return String(j.error);
  } catch { /* texte brut */ }
  return res.status >= 500
    ? "Le serveur n'a pas répondu correctement (redémarrage en cours ?). Réessayez dans un instant."
    : "Le serveur n'a pas pu traiter ce classeur.";
}

export default function PartenairesPage() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [blob, setBlob] = useState<Blob | null>(null);
  const [outName, setOutName] = useState("");
  const [inName, setInName] = useState("");
  const [sheets, setSheets] = useState<SheetRow[]>([]);
  const [meta, setMeta] = useState<Meta>({});
  const [stats, setStats] = useState<Record<string, number>>({});
  const [elapsed, setElapsed] = useState(0);
  const [query, setQuery] = useState("");
  const [sort, setSort] = useState<SortMode>("tcd");
  const resultRef = useRef<HTMLElement>(null);

  useEffect(() => {
    if (blob) resultRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }, [blob]);

  const download = (b = blob, name = outName) => {
    if (!b) return;
    const url = URL.createObjectURL(b);
    const a = document.createElement("a");
    a.href = url;
    a.download = name || "Classeur - par partenaire.xlsx";
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const process = async (file: File) => {
    if (!file) return;
    setBusy(true);
    setError("");
    setBlob(null);
    setSheets([]);
    setInName(file.name);
    const t0 = performance.now();
    const fd = new FormData();
    fd.append("file", file);
    try {
      // 1) traitement → synthèse (JSON)
      const res = await fetch("/api/partenaires/split", { method: "POST", body: fd });
      if (!res.ok) throw new Error(await errorText(res));
      const data = (await res.json()) as SplitResponse;
      // 2) téléchargement du classeur complet
      const fileRes = await fetch(`/api/partenaires/split/${encodeURIComponent(data.id)}`);
      if (!fileRes.ok) throw new Error(await errorText(fileRes));
      const b = await fileRes.blob();

      setSheets(data.feuilles.map((f) => [f.partenaire, f.feuille, f.lignes, f.total, f.tcd] as SheetRow));
      setMeta({ tcd: data.tcd, source: data.source, champ: data.champ, valeur: data.valeur });
      setStats({ lignes: data.lignes, ignorees: data.ignorees, ecarts: data.ecarts, filtres: data.filtres ? 1 : 0, ms: data.ms });
      setElapsed((performance.now() - t0) / 1000);
      setOutName(data.fichier);
      setBlob(b);
      download(b, data.fichier);
    } catch (e: unknown) {
      const msg = (e as Error)?.message || "Échec du traitement.";
      setError(/failed to fetch/i.test(msg) ? "Serveur injoignable. Réessayez dans un instant." : msg);
    } finally {
      setBusy(false);
    }
  };

  const reset = () => {
    setBlob(null);
    setSheets([]);
    setError("");
    setQuery("");
  };

  const total = useMemo(() => sheets.reduce((n, s) => n + s[3], 0), [sheets]);
  const maxTotal = useMemo(() => Math.max(1, ...sheets.map((s) => Math.abs(s[3]))), [sheets]);
  const shown = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = sheets.map((s, i) => ({ s, i })).filter(({ s }) => !q || s[0].toLowerCase().includes(q) || s[1].toLowerCase().includes(q));
    if (sort === "montant") list.sort((a, b) => b.s[3] - a.s[3]);
    else if (sort === "lignes") list.sort((a, b) => b.s[2] - a.s[2]);
    return list;
  }, [sheets, query, sort]);
  const ecarts = stats.ecarts ?? 0;

  return (
    <main className={`kx-page ${styles.page}`}>
      <KxHeader
        icon={FileStack}
        eyebrow="Ventilation · TCD"
        title={<>Détail par <em>partenaire</em></>}
        subtitle="Déposez le classeur avec son TCD : chaque valeur « Somme de Mt SST » est ouverte comme un double-clic, dans une feuille au nom du partenaire. Vous récupérez le fichier complet."
        actions={blob ? (
          <button type="button" className="kx-btn kx-btn-ghost" onClick={reset}>
            <RotateCcw size={15} /> Nouveau fichier
          </button>
        ) : undefined}
      />

      {/* COMMENT ÇA MARCHE */}
      <section className={styles.flow} aria-label="Fonctionnement">
        {[
          { icon: Table2, title: "Le TCD", text: "Une ligne par partenaire, avec sa somme." },
          { icon: MousePointerClick, title: "Double-clic automatique", text: "Toutes les valeurs, du premier au dernier partenaire." },
          { icon: Layers3, title: "Une feuille par partenaire", text: "Ses lignes détaillées, dans un tableau Excel." },
          { icon: FileSpreadsheet, title: "Fichier complet", text: "Feuilles d'origine + TCD intacts, téléchargé aussitôt." },
        ].map((st, i) => {
          const Icon = st.icon;
          return (
            <div key={st.title} className={styles.step} style={{ animationDelay: `${i * 0.07}s` }}>
              <span className={styles.stepIcon}><Icon size={18} /></span>
              <span className={styles.stepNum}>{String(i + 1).padStart(2, "0")}</span>
              <b>{st.title}</b>
              <small>{st.text}</small>
            </div>
          );
        })}
      </section>

      {error && <KxAlert tone="bad">{error}</KxAlert>}

      <KxDropzone
        onFile={process}
        busy={busy}
        accept=".xlsx,.xlsm"
        icon={FileStack}
        title="Glissez le classeur avec son TCD ici"
        hint="ou cliquez pour parcourir · .xlsx"
        busyTitle={`Ouverture de chaque partenaire… ${inName ? `(${inName})` : ""}`}
        busyHint="Lecture du TCD, répartition des lignes, création des feuilles"
      />

      {/* RÉSULTAT */}
      <AnimatePresence>
        {blob && (
          <motion.section
            ref={resultRef}
            className={styles.result}
            initial={{ opacity: 0, y: 14 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.4, ease: [0.22, 1, 0.36, 1] }}
          >
            <div className={styles.resultHead}>
              <span className={styles.doneIcon}><CheckCircle2 size={22} /></span>
              <div className={styles.resultTitle}>
                <h2>{outName}</h2>
                <p>
                  TCD « {meta.tcd} » · source « {meta.source} » · {meta.champ} / {meta.valeur} ·{" "}
                  {elapsed.toLocaleString("fr-FR", { maximumFractionDigits: 1 })} s
                </p>
              </div>
              <button type="button" className="kx-btn" onClick={() => download()}>
                <DownloadCloud size={16} /> Télécharger
              </button>
            </div>

            <div className={styles.kpis}>
              <div className={styles.kpi}><Layers3 size={17} /><b><KxCount value={sheets.length} /></b><small>feuilles créées</small></div>
              <div className={styles.kpi}><Rows3 size={17} /><b><KxCount value={stats.lignes ?? 0} /></b><small>lignes réparties</small></div>
              <div className={styles.kpi}><Table2 size={17} /><b>{eur(total)}</b><small>{meta.valeur || "total"}</small></div>
              <div className={styles.kpi} data-tone={ecarts ? "warn" : "ok"}>
                {ecarts ? <AlertTriangle size={17} /> : <CheckCircle2 size={17} />}
                <b>{ecarts ? ecarts : "0"}</b>
                <small>{ecarts ? "écart(s) avec le TCD" : "écart : chaque feuille = valeur du TCD"}</small>
              </div>
            </div>

            {(stats.filtres === 1 || (stats.ignorees ?? 0) > 0) && (
              <div className={styles.notes}>
                {stats.filtres === 1 && (
                  <span><AlertTriangle size={14} /> Le TCD contient des filtres : les feuilles reprennent toutes les lignes de chaque partenaire.</span>
                )}
                {(stats.ignorees ?? 0) > 0 && (
                  <span><AlertTriangle size={14} /> {stats.ignorees} ligne(s) sans {meta.champ || "partenaire"} (« (vide) ») non réparties.</span>
                )}
              </div>
            )}

            <div className={styles.toolbar}>
              <label className={styles.search}>
                <Search size={15} />
                <input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Chercher un partenaire…" aria-label="Chercher un partenaire" />
                <span>{shown.length}</span>
              </label>
              <div className={styles.sorts} role="radiogroup" aria-label="Trier">
                {([
                  { id: "tcd", label: "Ordre du TCD", icon: ListOrdered },
                  { id: "montant", label: "Montant", icon: ArrowDownWideNarrow },
                  { id: "lignes", label: "Lignes", icon: Rows3 },
                ] as { id: SortMode; label: string; icon: typeof Rows3 }[]).map((o) => {
                  const Icon = o.icon;
                  return (
                    <button key={o.id} type="button" role="radio" aria-checked={sort === o.id}
                      className={`${styles.sortBtn} ${sort === o.id ? styles.sortOn : ""}`} onClick={() => setSort(o.id)}>
                      {sort === o.id && <motion.span layoutId="partenaires-sort" className={styles.sortPill} transition={{ type: "spring", stiffness: 520, damping: 40 }} />}
                      <Icon size={14} /> <span>{o.label}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <ul className={styles.grid}>
              {shown.map(({ s, i }, k) => {
                const ok = s[4] === null || Math.abs(s[3] - s[4]) < 0.01;
                return (
                  <li key={s[1]} className={styles.card} style={{ animationDelay: `${Math.min(k, 24) * 22}ms` }} data-ok={ok ? "1" : "0"}>
                    <span className={styles.tab}>
                      <i>{String(i + 1).padStart(3, "0")}</i>
                      <b title={s[1]}>{s[1]}</b>
                    </span>
                    <span className={styles.amount} data-neg={s[3] < 0 ? "1" : "0"}>{eur(s[3])}</span>
                    <span className={styles.bar} aria-hidden><em style={{ transform: `scaleX(${Math.abs(s[3]) / maxTotal})` }} /></span>
                    <span className={styles.meta}>
                      <span>{s[2].toLocaleString("fr-FR")} ligne{s[2] > 1 ? "s" : ""}</span>
                      {ok ? (
                        <span className={styles.match}><CheckCircle2 size={12} /> = TCD</span>
                      ) : (
                        <span className={styles.diff}><AlertTriangle size={12} /> TCD {s[4] !== null ? eur(s[4]) : "—"}</span>
                      )}
                    </span>
                  </li>
                );
              })}
              {shown.length === 0 && <li className={styles.empty}>Aucun partenaire pour « {query} »</li>}
            </ul>
          </motion.section>
        )}
      </AnimatePresence>
    </main>
  );
}
