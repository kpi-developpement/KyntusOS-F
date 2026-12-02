package com.kyntus.Workflow.service;

import org.apache.poi.ss.usermodel.Cell;
import org.apache.poi.ss.usermodel.CellStyle;
import org.apache.poi.ss.usermodel.FillPatternType;
import org.apache.poi.ss.usermodel.IndexedColors;
import org.apache.poi.ss.usermodel.Row;
import org.apache.poi.ss.usermodel.Sheet;
import org.apache.poi.ss.util.CellRangeAddress;
import org.apache.poi.xssf.streaming.SXSSFSheet;
import org.apache.poi.xssf.streaming.SXSSFWorkbook;
import org.apache.poi.ss.usermodel.Font;
import org.dhatim.fastexcel.reader.ReadableWorkbook;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.io.ByteArrayOutputStream;
import java.io.InputStream;
import java.util.ArrayList;
import java.util.HashMap;
import java.util.Iterator;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.regex.Pattern;
import java.util.stream.Stream;

/**
 * ⚙️ MOTEUR DE PARAMÉTRAGE.
 *
 * Lit la feuille « Feuil1 » (sinon la 1re), applique pour chaque ligne « à contester »
 * les règles INST / MES / MAT / LOGISTIQUE / SUPPORT de la grille choisie (Kyntus ou Tisseo),
 * et réécrit le fichier : cellules modifiées en vert + une feuille « Synthese ».
 *
 * Perf : lecture en streaming (fastexcel), écriture en streaming (SXSSF, 500 lignes en RAM),
 * colonnes résolues une seule fois (aucune recherche par cellule).
 */
@Service
public class ParametrageMasterService {

    private final InstParametrageService instService;
    private final MesParametrageService mesService;
    private final MatParametrageService matService;
    private final LogistiqueParametrageService logService;
    private final SupportParametrageService supportService;

    private static final Pattern NUMBER = Pattern.compile("-?\\d+(\\.\\d+)?");
    private static final Pattern LOR = Pattern.compile("^LOR-\\d+", Pattern.CASE_INSENSITIVE);
    private static final Pattern EPS = Pattern.compile("^EPS-\\d+", Pattern.CASE_INSENSITIVE);
    private static final String[] MODULES = {"INST", "MES", "MAT", "LOGISTIQUE", "SUPPORT"};

    public ParametrageMasterService(
            InstParametrageService instService,
            MesParametrageService mesService,
            MatParametrageService matService,
            LogistiqueParametrageService logService,
            SupportParametrageService supportService) {
        this.instService = instService;
        this.mesService = mesService;
        this.matService = matService;
        this.logService = logService;
        this.supportService = supportService;
    }

    /** Résultat + compteurs affichés par la page. */
    public record Result(byte[] bytes, ParametrageGrille grille, int lignes, int aContester, int lignesModifiees,
                         int cellulesModifiees, Map<String, Integer> parModule, int prixInconnus,
                         int idsLor, int idsEps, String feuille) {

        public String statsHeader() {
            StringBuilder sb = new StringBuilder()
                    .append("grille=").append(grille)
                    .append(";lignes=").append(lignes)
                    .append(";contester=").append(aContester)
                    .append(";modifiees=").append(lignesModifiees)
                    .append(";cellules=").append(cellulesModifiees)
                    .append(";inconnus=").append(prixInconnus)
                    .append(";lor=").append(idsLor)
                    .append(";eps=").append(idsEps);
            parModule.forEach((k, v) -> sb.append(';').append(k.toLowerCase(Locale.ROOT)).append('=').append(v));
            return sb.toString();
        }
    }

    // ------------------------------------------------------------------ parsing
    private static double parseDoubleSafe(String val) {
        if (val == null || val.isEmpty()) return 0.0;
        try { return Double.parseDouble(val.replace(",", ".").replace(" ", "")); } catch (Exception e) { return 0.0; }
    }

    private static boolean parseBoolSafe(String val) {
        if (val == null || val.isEmpty()) return false;
        String v = val.toLowerCase(Locale.ROOT);
        return v.equals("true") || v.equals("vrai") || v.equals("1");
    }

    private static int parseIntSafe(String val) {
        if (val == null || val.isEmpty()) return 0;
        try { return (int) Double.parseDouble(val.replace(",", ".")); } catch (Exception e) { return 0; }
    }

    /** « estZoneComplexe  », « EstZoneComplexe » → « estzonecomplexe ». */
    static String key(String header) {
        return header == null ? "" : header.trim().toLowerCase(Locale.ROOT).replaceAll("\\s+", " ");
    }

    /** Compatibilité : grille Kyntus, renvoie seulement le fichier. */
    public byte[] processParametrageFile(MultipartFile file) throws Exception {
        return process(file, ParametrageGrille.KYNTUS).bytes();
    }

    public Result process(MultipartFile file, ParametrageGrille grille) throws Exception {
        try (InputStream inputStream = file.getInputStream();
             ReadableWorkbook wbReader = new ReadableWorkbook(inputStream);
             SXSSFWorkbook wbWriter = new SXSSFWorkbook(500)) {
            wbWriter.setCompressTempFiles(true);

            // Feuille « Feuil1 » si elle existe, sinon la première
            org.dhatim.fastexcel.reader.Sheet inputSheet = wbReader.getSheets()
                    .filter(s -> s.getName() != null && s.getName().trim().equalsIgnoreCase("Feuil1"))
                    .findFirst()
                    .orElseGet(wbReader::getFirstSheet);

            SXSSFSheet outputSheet = wbWriter.createSheet("Resultat_Parametrage");

            // 🎨 styles créés UNE fois
            CellStyle greenStyle = wbWriter.createCellStyle();
            greenStyle.setFillForegroundColor(IndexedColors.LIGHT_GREEN.getIndex());
            greenStyle.setFillPattern(FillPatternType.SOLID_FOREGROUND);
            CellStyle headerStyle = wbWriter.createCellStyle();
            Font bold = wbWriter.createFont();
            bold.setBold(true);
            headerStyle.setFont(bold);

            int lignes = 0, aContester = 0, lignesModifiees = 0, cellulesModifiees = 0, prixInconnus = 0, idsLor = 0, idsEps = 0;
            Map<String, Integer> parModule = new LinkedHashMap<>();
            for (String m : MODULES) parModule.put(m, 0);

            try (Stream<org.dhatim.fastexcel.reader.Row> rowStream = inputSheet.openStream()) {
                Iterator<org.dhatim.fastexcel.reader.Row> rowIterator = rowStream.iterator();
                if (!rowIterator.hasNext()) {
                    throw new IllegalArgumentException("Le fichier est vide.");
                }

                // ---- en-têtes : résolus une seule fois ----
                org.dhatim.fastexcel.reader.Row headerRowReader = rowIterator.next();
                Row headerRowWriter = outputSheet.createRow(0);
                List<String> headers = new ArrayList<>();
                List<String> keys = new ArrayList<>();
                Map<String, Integer> idx = new HashMap<>();
                for (int i = 0; i < headerRowReader.getCellCount(); i++) {
                    String colName = headerRowReader.getCellText(i);
                    String clean = colName == null ? "" : colName.trim();
                    headers.add(clean);
                    keys.add(key(clean));
                    if (!clean.isEmpty()) idx.putIfAbsent(key(clean), i);
                    Cell hc = headerRowWriter.createCell(i);
                    hc.setCellValue(clean);
                    hc.setCellStyle(headerStyle);
                }
                if (!idx.containsKey("action")) {
                    throw new IllegalArgumentException("Colonne « Action » introuvable dans la feuille « "
                            + inputSheet.getName() + " ».");
                }
                final int nCols = headers.size();
                outputSheet.createFreezePane(0, 1);

                int outputRowNum = 1;
                String[] values = new String[nCols];

                while (rowIterator.hasNext()) {
                    org.dhatim.fastexcel.reader.Row rowReader = rowIterator.next();
                    int cellCount = rowReader.getCellCount();
                    boolean empty = true;
                    for (int i = 0; i < nCols; i++) {
                        String v = i < cellCount ? rowReader.getCellText(i) : null;
                        values[i] = v == null ? "" : v.trim();
                        if (!values[i].isEmpty()) {
                            empty = false;
                            if (LOR.matcher(values[i]).find()) idsLor++;
                            else if (EPS.matcher(values[i]).find()) idsEps++;
                        }
                    }
                    if (empty) continue;
                    lignes++;

                    String action = get(values, idx, "action");
                    String a = action.toLowerCase(Locale.ROOT);
                    boolean contest = a.contains("contest") && !a.contains("valid");
                    if (contest) aContester++;

                    // --- EXTRACTIONS ---
                    double instPrice = parseDoubleSafe(get(values, idx, "inst"));
                    double mesPrice = parseDoubleSafe(get(values, idx, "mes"));
                    double logPrice = parseDoubleSafe(get(values, idx, "logistique"));
                    double matPrice = parseDoubleSafe(get(values, idx, "materiel"));
                    double supPrice = parseDoubleSafe(get(values, idx, "support"));

                    if (contest) {
                        if (instPrice > 0 && !instService.knowsPrice(grille, instPrice)) prixInconnus++;
                        if (mesPrice > 0 && !mesService.knowsPrice(grille, mesPrice)) prixInconnus++;
                    }

                    // 🚀 MOTEURS MÉTIERS (chaque mise à jour garde la trace de son module)
                    Map<String, Object> updates = new HashMap<>();
                    Map<String, String> moduleOf = new HashMap<>();
                    merge(updates, moduleOf, "INST", instService.processInstLogic(grille, instPrice,
                            get(values, idx, "type installation"), action,
                            parseBoolSafe(get(values, idx, "estzonecomplexe")), parseBoolSafe(get(values, idx, "estpreappel"))));
                    merge(updates, moduleOf, "MES", mesService.processMesLogic(grille, mesPrice, action,
                            parseBoolSafe(get(values, idx, "estdiagnosticinternet")),
                            parseBoolSafe(get(values, idx, "estdiagnostictelephone")),
                            parseBoolSafe(get(values, idx, "estdiagnostictv")),
                            parseBoolSafe(get(values, idx, "estmiseenservice")),
                            parseBoolSafe(get(values, idx, "estbranchement")),
                            parseBoolSafe(get(values, idx, "estdiagnosticwifi"))));
                    merge(updates, moduleOf, "MAT", matService.processMatLogic(matPrice, action,
                            parseBoolSafe(get(values, idx, "estfournisseurbytel"))));
                    merge(updates, moduleOf, "LOGISTIQUE", logService.processLogistiqueLogic(grille, logPrice, action,
                            parseIntSafe(get(values, idx, "nombrerepeteursposes"))));
                    merge(updates, moduleOf, "SUPPORT", supportService.processSupportLogic(supPrice, action,
                            parseDoubleSafe(get(values, idx, "montantdevis"))));

                    // ✍️ ÉCRITURE
                    Row rowWriter = outputSheet.createRow(outputRowNum++);
                    boolean rowChanged = false;
                    java.util.Set<String> touchedModules = new java.util.HashSet<>();
                    for (int i = 0; i < nCols; i++) {
                        Cell cell = rowWriter.createCell(i);
                        String orig = values[i];
                        String origLower = orig.toLowerCase(Locale.ROOT);
                        Object updated = keys.get(i).isEmpty() ? null : updates.get(keys.get(i));

                        if (updated != null) {
                            boolean modified;
                            if (updated instanceof Boolean b) {
                                boolean oldVal = origLower.equals("true") || origLower.equals("vrai") || origLower.equals("1");
                                modified = b != oldVal;
                                cell.setCellValue(b ? "true" : "false");
                            } else if (updated instanceof Number n) {
                                double newVal = n.doubleValue();
                                double oldVal = parseDoubleSafe(orig);
                                modified = Math.abs(newVal - oldVal) > 1e-9;
                                cell.setCellValue(newVal);
                            } else {
                                String newVal = updated.toString().trim();
                                modified = !newVal.equalsIgnoreCase(orig);
                                cell.setCellValue(newVal);
                            }
                            if (modified) {
                                cell.setCellStyle(greenStyle);
                                cellulesModifiees++;
                                rowChanged = true;
                                touchedModules.add(moduleOf.get(keys.get(i)));
                            }
                        } else if (origLower.equals("true") || origLower.equals("false") || origLower.equals("vrai") || origLower.equals("faux")) {
                            cell.setCellValue(origLower.equals("true") || origLower.equals("vrai") ? "true" : "false");
                        } else if (NUMBER.matcher(orig).matches()) {
                            cell.setCellValue(Double.parseDouble(orig));
                        } else {
                            cell.setCellValue(orig);
                        }
                    }
                    if (rowChanged) lignesModifiees++;
                    for (String m : touchedModules) if (m != null) parModule.merge(m, 1, Integer::sum);
                }

                if (outputRowNum > 1 && nCols > 0) {
                    outputSheet.setAutoFilter(new CellRangeAddress(0, outputRowNum - 1, 0, nCols - 1));
                }
            }

            // 📋 FEUILLE DE SYNTHÈSE
            Sheet synth = wbWriter.createSheet("Synthese");
            int r = 0;
            r = line(synth, r, "Grille", grille.name(), headerStyle);
            r = line(synth, r, "Feuille lue", inputSheet.getName(), null);
            r = line(synth, r, "Lignes", lignes, null);
            r = line(synth, r, "Lignes à contester", aContester, null);
            r = line(synth, r, "Lignes modifiées", lignesModifiees, null);
            r = line(synth, r, "Cellules modifiées (vert)", cellulesModifiees, null);
            for (String m : MODULES) r = line(synth, r, "  dont " + m, parModule.get(m), null);
            line(synth, r, "Montants INST/MES non reconnus", prixInconnus, null);
            synth.setColumnWidth(0, 34 * 256);
            synth.setColumnWidth(1, 18 * 256);

            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wbWriter.write(out);
            wbWriter.dispose();
            return new Result(out.toByteArray(), grille, lignes, aContester, lignesModifiees, cellulesModifiees,
                    parModule, prixInconnus, idsLor, idsEps, inputSheet.getName());
        }
    }

    private static String get(String[] values, Map<String, Integer> idx, String key) {
        Integer i = idx.get(key);
        return i == null || i >= values.length ? "" : values[i];
    }

    private static void merge(Map<String, Object> updates, Map<String, String> moduleOf, String module, Map<String, Object> part) {
        for (Map.Entry<String, Object> e : part.entrySet()) {
            String k = key(e.getKey());
            updates.put(k, e.getValue());
            moduleOf.put(k, module);
        }
    }

    private static int line(Sheet sheet, int r, String label, Object value, CellStyle style) {
        Row row = sheet.createRow(r);
        Cell c0 = row.createCell(0);
        c0.setCellValue(label);
        Cell c1 = row.createCell(1);
        if (value instanceof Number n) c1.setCellValue(n.doubleValue());
        else c1.setCellValue(String.valueOf(value));
        if (style != null) { c0.setCellStyle(style); c1.setCellStyle(style); }
        return r + 1;
    }
}
