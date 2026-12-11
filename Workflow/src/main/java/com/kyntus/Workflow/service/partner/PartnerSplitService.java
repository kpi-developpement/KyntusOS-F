package com.kyntus.Workflow.service.partner;

import org.springframework.stereotype.Service;
import org.w3c.dom.Document;
import org.w3c.dom.Element;
import org.w3c.dom.NodeList;

import javax.xml.XMLConstants;
import javax.xml.parsers.DocumentBuilderFactory;
import javax.xml.stream.XMLInputFactory;
import javax.xml.stream.XMLStreamConstants;
import javax.xml.stream.XMLStreamReader;
import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.regex.Matcher;
import java.util.regex.Pattern;
import java.util.zip.ZipEntry;
import java.util.zip.ZipFile;
import java.util.zip.ZipOutputStream;

/**
 * 🧩 DÉTAIL PAR PARTENAIRE (= « double-clic » sur chaque valeur du TCD).
 *
 * Pour chaque ligne du tableau croisé dynamique (ex : PARTENAIRE / Somme de Mt SST), crée une feuille
 * au nom du partenaire contenant toutes ses lignes de la feuille source, dans un tableau Excel,
 * puis renvoie LE FICHIER COMPLET.
 *
 * Le classeur d'origine n'est jamais réécrit : on recopie ses parties telles quelles (TCD, styles,
 * mises en forme intactes) et on AJOUTE seulement les nouvelles feuilles + tableaux dans le paquet.
 * Les lignes sont recopiées depuis le XML de la feuille source (mêmes styles, mêmes chaînes partagées),
 * en streaming : 65 000 lignes ≈ 1 à 2 s.
 */
@Service
public class PartnerSplitService {

    private static final String NS_MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
    private static final String NS_REL = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
    private static final String NS_PKG_REL = "http://schemas.openxmlformats.org/package/2006/relationships";
    private static final String CT_SHEET = "application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml";
    private static final String CT_TABLE = "application/vnd.openxmlformats-officedocument.spreadsheetml.table+xml";
    private static final String REL_SHEET = NS_REL + "/worksheet";
    private static final String REL_TABLE = NS_REL + "/table";
    private static final Pattern CELL_REF = Pattern.compile("^([A-Z]+)(\\d+)$");

    /** Une feuille créée. */
    public record PartnerSheet(String partner, String sheetName, int rows, double total, Double tcdValue) {
        public boolean matchesTcd() {
            return tcdValue == null || Math.abs(total - tcdValue) < 0.01;
        }
    }

    public record Result(byte[] bytes, String pivotSheet, String sourceSheet, String rowField, String dataField,
                         List<PartnerSheet> sheets, int sourceRows, int ignoredRows, boolean pivotHasFilters) {
        public long mismatches() {
            return sheets.stream().filter(s -> !s.matchesTcd()).count();
        }
    }

    // =====================================================================
    // ENTRY POINT
    // =====================================================================
    public Result split(InputStream input) throws Exception {
        Path tmp = Files.createTempFile("kx-split-", ".xlsx");
        try {
            Files.copy(input, tmp, java.nio.file.StandardCopyOption.REPLACE_EXISTING);
            try (ZipFile zip = new ZipFile(tmp.toFile())) {
                return split(zip);
            }
        } catch (java.util.zip.ZipException e) {
            throw new IllegalArgumentException("Ce fichier n'est pas un classeur Excel .xlsx valide.");
        } finally {
            Files.deleteIfExists(tmp);
        }
    }

    private Result split(ZipFile zip) throws Exception {
        // ---------- 1. classeur : feuilles + relations ----------
        Document wbDoc = dom(zip, "xl/workbook.xml");
        Map<String, String> wbRels = rels(zip, "xl/_rels/workbook.xml.rels"); // rId -> chemin complet
        List<SheetInfo> sheets = new ArrayList<>();
        NodeList sheetNodes = wbDoc.getElementsByTagNameNS(NS_MAIN, "sheet");
        int maxSheetId = 0;
        for (int i = 0; i < sheetNodes.getLength(); i++) {
            Element e = (Element) sheetNodes.item(i);
            String rid = e.getAttributeNS(NS_REL, "id");
            sheets.add(new SheetInfo(e.getAttribute("name"), wbRels.get(rid)));
            maxSheetId = Math.max(maxSheetId, parseInt(e.getAttribute("sheetId")));
        }
        Map<String, String> cacheIdToDef = new HashMap<>();
        NodeList caches = wbDoc.getElementsByTagNameNS(NS_MAIN, "pivotCache");
        for (int i = 0; i < caches.getLength(); i++) {
            Element e = (Element) caches.item(i);
            cacheIdToDef.put(e.getAttribute("cacheId"), wbRels.get(e.getAttributeNS(NS_REL, "id")));
        }

        // ---------- 2. le TCD : feuille « TCD » en priorité ----------
        Pivot pivot = findPivot(zip, sheets, cacheIdToDef);
        List<String> sst = sharedStrings(zip);

        // ---------- 3. ordre des partenaires = ordre affiché dans le TCD ----------
        LinkedHashMap<String, Double> tcdOrder = readPivotLabels(zip, pivot, sst);

        // ---------- 4. lecture de la feuille source, regroupement par partenaire ----------
        SheetInfo source = sheets.stream().filter(s -> s.name.equals(pivot.sourceSheet)).findFirst()
                .orElseThrow(() -> new IllegalArgumentException("Feuille source du TCD introuvable : « " + pivot.sourceSheet + " »."));
        SourceScan scan = scanSource(zip, source.path, pivot, sst);

        // ---------- 5. nouvelles feuilles (ordre du TCD, puis éventuels oubliés) ----------
        List<String> order = new ArrayList<>();
        Set<String> seen = new HashSet<>();
        for (String label : tcdOrder.keySet()) {
            String k = key(label);
            if (scan.groups.containsKey(k) && seen.add(k)) order.add(k);
        }
        for (String k : scan.groups.keySet()) if (seen.add(k)) order.add(k);
        if (order.isEmpty()) {
            throw new IllegalArgumentException("Aucune ligne à répartir : la colonne « " + pivot.rowField + " » est vide.");
        }

        Set<String> usedNames = new HashSet<>();
        for (SheetInfo s : sheets) usedNames.add(s.name.toLowerCase(Locale.ROOT));
        Set<String> usedParts = new HashSet<>();
        int maxTableId = 0;
        for (Enumeration<? extends ZipEntry> en = zip.entries(); en.hasMoreElements(); ) {
            ZipEntry ze = en.nextElement();
            usedParts.add(ze.getName());
            if (ze.getName().startsWith("xl/tables/") && ze.getName().endsWith(".xml")) {
                Matcher m = Pattern.compile("\\bid=\"(\\d+)\"").matcher(readHead(zip, ze, 4000));
                if (m.find()) maxTableId = Math.max(maxTableId, parseInt(m.group(1)));
            }
        }

        String relPrefix = relPrefix(zip);
        StringBuilder sheetsXml = new StringBuilder();
        StringBuilder relsXml = new StringBuilder();
        StringBuilder typesXml = new StringBuilder();
        Map<String, byte[]> newParts = new LinkedHashMap<>();
        List<PartnerSheet> created = new ArrayList<>();
        int n = 0;
        for (String k : order) {
            Group g = scan.groups.get(k);
            n++;
            String sheetName = uniqueSheetName(g.label, usedNames);
            String sheetPart = uniquePart("xl/worksheets/kxpartner", ".xml", n, usedParts);
            String tablePart = uniquePart("xl/tables/kxpartnertable", ".xml", n, usedParts);
            int tableId = maxTableId + n;
            String rid = "rIdKxP" + n;
            int lastRow = g.rows + 1;
            String ref = "A1:" + col(scan.lastCol) + lastRow;

            newParts.put(sheetPart, sheetXml(scan, g, ref).getBytes(StandardCharsets.UTF_8));
            newParts.put(rels(sheetPart), ("<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                    + "<Relationships xmlns=\"" + NS_PKG_REL + "\"><Relationship Id=\"rId1\" Type=\"" + REL_TABLE
                    + "\" Target=\"../tables/" + tablePart.substring("xl/tables/".length()) + "\"/></Relationships>")
                    .getBytes(StandardCharsets.UTF_8));
            newParts.put(tablePart, tableXml(tableId, "KxPartenaire_" + n, ref, scan.headerNames).getBytes(StandardCharsets.UTF_8));

            sheetsXml.append("<sheet name=\"").append(esc(sheetName)).append("\" sheetId=\"").append(maxSheetId + n)
                    .append("\" ").append(relPrefix).append(":id=\"").append(rid).append("\"/>");
            relsXml.append("<Relationship Id=\"").append(rid).append("\" Type=\"").append(REL_SHEET)
                    .append("\" Target=\"").append(sheetPart.substring("xl/".length())).append("\"/>");
            typesXml.append("<Override PartName=\"/").append(sheetPart).append("\" ContentType=\"").append(CT_SHEET).append("\"/>")
                    .append("<Override PartName=\"/").append(tablePart).append("\" ContentType=\"").append(CT_TABLE).append("\"/>");
            created.add(new PartnerSheet(g.label, sheetName, g.rows, round2(g.total), tcdOrder.get(g.label) != null
                    ? Double.valueOf(round2(tcdOrder.get(g.label))) : findTcd(tcdOrder, k)));
        }

        // ---------- 6. paquet de sortie : parties d'origine + ajouts ----------
        String workbookXml = new String(read(zip, "xl/workbook.xml"), StandardCharsets.UTF_8)
                .replaceFirst("</sheets>", java.util.regex.Matcher.quoteReplacement(sheetsXml + "</sheets>"));
        String wbRelsXml = new String(read(zip, "xl/_rels/workbook.xml.rels"), StandardCharsets.UTF_8)
                .replaceFirst("</Relationships>", java.util.regex.Matcher.quoteReplacement(relsXml + "</Relationships>"));
        String typesXmlAll = new String(read(zip, "[Content_Types].xml"), StandardCharsets.UTF_8)
                .replaceFirst("</Types>", java.util.regex.Matcher.quoteReplacement(typesXml + "</Types>"));

        ByteArrayOutputStream out = new ByteArrayOutputStream();
        try (ZipOutputStream zos = new ZipOutputStream(out)) {
            zos.setLevel(6);
            for (Enumeration<? extends ZipEntry> en = zip.entries(); en.hasMoreElements(); ) {
                ZipEntry ze = en.nextElement();
                if (ze.isDirectory()) continue;
                byte[] data = switch (ze.getName()) {
                    case "xl/workbook.xml" -> workbookXml.getBytes(StandardCharsets.UTF_8);
                    case "xl/_rels/workbook.xml.rels" -> wbRelsXml.getBytes(StandardCharsets.UTF_8);
                    case "[Content_Types].xml" -> typesXmlAll.getBytes(StandardCharsets.UTF_8);
                    default -> null;
                };
                zos.putNextEntry(new ZipEntry(ze.getName()));
                if (data != null) zos.write(data);
                else try (InputStream in = zip.getInputStream(ze)) { in.transferTo(zos); }
                zos.closeEntry();
            }
            for (Map.Entry<String, byte[]> e : newParts.entrySet()) {
                zos.putNextEntry(new ZipEntry(e.getKey()));
                zos.write(e.getValue());
                zos.closeEntry();
            }
        }
        return new Result(out.toByteArray(), pivot.sheetName, pivot.sourceSheet, pivot.rowField, pivot.dataFieldName,
                created, scan.sourceRows, scan.ignoredRows, pivot.hasFilters);
    }

    // =====================================================================
    // TCD
    // =====================================================================
    private record SheetInfo(String name, String path) { }

    private static final class Pivot {
        String sheetName, sheetPath, sourceSheet, rowField, dataFieldName;
        int refCol0, refRow0, refColN, refRowN; // zone source (0-based colonnes, 1-based lignes)
        int rowFieldIdx = -1, dataFieldIdx = -1;
        int locCol0, locRow0, locRowN, firstDataRow;
        boolean grandTotal = true, hasFilters;
    }

    private Pivot findPivot(ZipFile zip, List<SheetInfo> sheets, Map<String, String> cacheIdToDef) throws Exception {
        List<SheetInfo> ordered = new ArrayList<>(sheets);
        ordered.sort(Comparator.comparingInt(s -> s.name.trim().equalsIgnoreCase("TCD") ? 0 : 1));
        String lastProblem = null;
        for (SheetInfo s : ordered) {
            if (s.path == null) continue;
            Map<String, String> r = rels(zip, rels(s.path));
            for (String target : r.values()) {
                if (!target.contains("pivotTables/")) continue;
                Document pt = dom(zip, target);
                Element def = pt.getDocumentElement();
                NodeList rowFields = def.getElementsByTagNameNS(NS_MAIN, "rowFields");
                NodeList dataFields = def.getElementsByTagNameNS(NS_MAIN, "dataField");
                if (rowFields.getLength() == 0 || dataFields.getLength() == 0) continue;
                NodeList fs = ((Element) rowFields.item(0)).getElementsByTagNameNS(NS_MAIN, "field");
                if (fs.getLength() != 1) {
                    lastProblem = "Le TCD de la feuille « " + s.name + " » a plusieurs champs en lignes : un seul est pris en charge.";
                    continue;
                }
                Pivot p = new Pivot();
                p.sheetName = s.name;
                p.sheetPath = s.path;
                p.rowFieldIdx = parseInt(((Element) fs.item(0)).getAttribute("x"));
                Element df = (Element) dataFields.item(0);
                p.dataFieldIdx = parseInt(df.getAttribute("fld"));
                p.dataFieldName = df.getAttribute("name");
                p.grandTotal = !"0".equals(def.getAttribute("rowGrandTotals"));
                p.hasFilters = def.getElementsByTagNameNS(NS_MAIN, "pageField").getLength() > 0
                        || new String(read(zip, target), StandardCharsets.UTF_8).contains(" h=\"1\"");
                Element loc = (Element) def.getElementsByTagNameNS(NS_MAIN, "location").item(0);
                int[] l = range(loc.getAttribute("ref"));
                p.locCol0 = l[0]; p.locRow0 = l[1]; p.locRowN = l[3];
                p.firstDataRow = parseInt(loc.getAttribute("firstDataRow"));

                String defPath = cacheIdToDef.get(def.getAttribute("cacheId"));
                if (defPath == null) continue;
                Document cd = dom(zip, defPath);
                Element ws = (Element) cd.getElementsByTagNameNS(NS_MAIN, "worksheetSource").item(0);
                if (ws == null || ws.getAttribute("sheet").isEmpty() || ws.getAttribute("ref").isEmpty()) {
                    lastProblem = "La source du TCD n'est pas une plage de feuille (tableau nommé ou source externe).";
                    continue;
                }
                p.sourceSheet = ws.getAttribute("sheet");
                int[] src = range(ws.getAttribute("ref"));
                p.refCol0 = src[0]; p.refRow0 = src[1]; p.refColN = src[2]; p.refRowN = src[3];
                NodeList cf = cd.getElementsByTagNameNS(NS_MAIN, "cacheField");
                p.rowField = p.rowFieldIdx < cf.getLength() ? ((Element) cf.item(p.rowFieldIdx)).getAttribute("name") : "?";
                return p;
            }
        }
        throw new IllegalArgumentException(lastProblem != null ? lastProblem
                : "Aucun tableau croisé dynamique trouvé (feuille « TCD » attendue).");
    }

    /** Libellés de la 1re colonne du TCD, dans l'ordre affiché → valeur affichée. */
    private LinkedHashMap<String, Double> readPivotLabels(ZipFile zip, Pivot p, List<String> sst) throws Exception {
        LinkedHashMap<String, Double> out = new LinkedHashMap<>();
        int first = p.locRow0 + p.firstDataRow;
        int last = p.locRowN - (p.grandTotal ? 1 : 0);
        Map<Integer, String[]> rows = new HashMap<>();
        try (InputStream in = zip.getInputStream(zip.getEntry(p.sheetPath))) {
            XMLStreamReader x = stax(in);
            int row = 0;
            while (x.hasNext()) {
                if (x.next() != XMLStreamConstants.START_ELEMENT) continue;
                if ("row".equals(x.getLocalName())) {
                    row = parseInt(x.getAttributeValue(null, "r"));
                } else if ("c".equals(x.getLocalName()) && row >= first && row <= last) {
                    int[] rc = cellRef(x.getAttributeValue(null, "r"));
                    if (rc[0] != p.locCol0 && rc[0] != p.locCol0 + 1) continue;
                    String v = cellText(x, sst);
                    rows.computeIfAbsent(row, k -> new String[2])[rc[0] - p.locCol0] = v;
                }
            }
        }
        for (int r = first; r <= last; r++) {
            String[] v = rows.get(r);
            if (v == null || v[0] == null || v[0].isBlank() || isBlankLabel(v[0])) continue;
            out.putIfAbsent(v[0], v[1] == null ? null : parseDoubleOrNull(v[1]));
        }
        return out;
    }

    private static Double findTcd(Map<String, Double> tcd, String k) {
        for (Map.Entry<String, Double> e : tcd.entrySet()) if (key(e.getKey()).equals(k)) return e.getValue() == null ? null : round2(e.getValue());
        return null;
    }

    // =====================================================================
    // FEUILLE SOURCE (streaming)
    // =====================================================================
    private static final class Group {
        String label;
        int rows;
        double total;
        final StringBuilder xml = new StringBuilder();
    }

    private static final class SourceScan {
        final LinkedHashMap<String, Group> groups = new LinkedHashMap<>();
        String headerRowXml = "";
        String colsXml = "";
        String sheetFormatPr = "";
        List<String> headerNames = new ArrayList<>();
        int lastCol; // 0-based
        int sourceRows, ignoredRows;
    }

    private SourceScan scanSource(ZipFile zip, String path, Pivot p, List<String> sst) throws Exception {
        SourceScan scan = new SourceScan();
        scan.lastCol = p.refColN;
        int partnerCol = p.refCol0 + p.rowFieldIdx;
        int dataCol = p.refCol0 + p.dataFieldIdx;
        int headerRow = p.refRow0;
        String[] headerTexts = new String[p.refColN - p.refCol0 + 1];

        try (InputStream in = zip.getInputStream(zip.getEntry(path))) {
            XMLStreamReader x = stax(in);
            StringBuilder cols = new StringBuilder();
            boolean inCols = false;
            // ligne courante
            int rowNum = 0;
            String rowAttrs = "";
            StringBuilder rowCells = null;
            String partner = null;
            double amount = 0;

            while (x.hasNext()) {
                int ev = x.next();
                if (ev == XMLStreamConstants.START_ELEMENT) {
                    String name = x.getLocalName();
                    switch (name) {
                        case "sheetFormatPr" -> scan.sheetFormatPr = "<sheetFormatPr" + attrs(x, Set.of()) + "/>";
                        case "cols" -> inCols = true;
                        case "col" -> { if (inCols) cols.append("<col").append(attrs(x, Set.of())).append("/>"); }
                        case "row" -> {
                            rowNum = parseInt(x.getAttributeValue(null, "r"));
                            rowAttrs = attrs(x, Set.of("r", "spans", "hidden", "outlineLevel", "collapsed"));
                            rowCells = new StringBuilder();
                            partner = null;
                            amount = 0;
                        }
                        case "c" -> {
                            if (rowCells == null || rowNum < headerRow || rowNum > p.refRowN) { skipElement(x); break; }
                            String r = x.getAttributeValue(null, "r");
                            int colIdx = r == null ? -1 : cellRef(r)[0];
                            if (colIdx < p.refCol0 || colIdx > p.refColN) { skipElement(x); break; }
                            String type = x.getAttributeValue(null, "t");
                            String style = x.getAttributeValue(null, "s");
                            // contenu de la cellule (valeur / texte en ligne), sans formule
                            String v = null;
                            StringBuilder inline = null;
                            int depth = 1;
                            while (depth > 0 && x.hasNext()) {
                                int e2 = x.next();
                                if (e2 == XMLStreamConstants.START_ELEMENT) {
                                    depth++;
                                    if ("v".equals(x.getLocalName())) { v = x.getElementText(); depth--; }
                                    else if ("t".equals(x.getLocalName())) { if (inline == null) inline = new StringBuilder(); inline.append(x.getElementText()); depth--; }
                                    else if ("f".equals(x.getLocalName())) { x.getElementText(); depth--; }
                                } else if (e2 == XMLStreamConstants.END_ELEMENT) depth--;
                            }
                            String text = "s".equals(type) ? (v == null ? "" : sstGet(sst, v))
                                    : "inlineStr".equals(type) ? (inline == null ? "" : inline.toString())
                                    : v == null ? "" : v;
                            if (rowNum == headerRow) headerTexts[colIdx - p.refCol0] = text;
                            if (colIdx == partnerCol) partner = text;
                            if (colIdx == dataCol) amount = parseDoubleOrZero(text);
                            // ré-écriture de la cellule (référence de ligne remplacée par un jeton)
                            String colLetters = col(colIdx);
                            rowCells.append("<c r=\"").append(colLetters).append("\u0000\"");
                            if (style != null) rowCells.append(" s=\"").append(style).append('"');
                            if (inline != null) {
                                rowCells.append(" t=\"inlineStr\"><is><t xml:space=\"preserve\">").append(esc(inline.toString())).append("</t></is></c>");
                            } else if (v == null) {
                                rowCells.append("/>");
                            } else {
                                if (type != null && !type.equals("n")) rowCells.append(" t=\"").append(type).append('"');
                                rowCells.append("><v>").append(esc(v)).append("</v></c>");
                            }
                        }
                        default -> { }
                    }
                } else if (ev == XMLStreamConstants.END_ELEMENT) {
                    String name = x.getLocalName();
                    if ("cols".equals(name)) { inCols = false; scan.colsXml = cols.length() == 0 ? "" : "<cols>" + cols + "</cols>"; }
                    else if ("row".equals(name) && rowCells != null) {
                        if (rowNum == headerRow) {
                            scan.headerRowXml = "<row r=\"1\"" + rowAttrs + ">" + rowCells.toString().replace("\u0000", "1") + "</row>";
                        } else if (rowNum > headerRow && rowNum <= p.refRowN) {
                            if (partner == null || partner.isBlank()) {
                                if (rowCells.length() > 0) scan.ignoredRows++;
                            } else {
                                scan.sourceRows++;
                                String k = key(partner);
                                Group g = scan.groups.computeIfAbsent(k, kk -> new Group());
                                if (g.label == null) g.label = partner;
                                g.rows++;
                                g.total += amount;
                                String rn = String.valueOf(g.rows + 1);
                                g.xml.append("<row r=\"").append(rn).append('"').append(rowAttrs).append('>')
                                        .append(rowCells.toString().replace("\u0000", rn)).append("</row>");
                            }
                        }
                        rowCells = null;
                    } else if ("sheetData".equals(name)) {
                        break;
                    }
                }
            }
        }
        // noms de colonnes du tableau : uniques et non vides (contrainte Excel)
        Set<String> names = new HashSet<>();
        for (int i = 0; i < headerTexts.length; i++) {
            String h = headerTexts[i] == null ? "" : headerTexts[i].replaceAll("[\\r\\n\\t]+", " ");
            if (h.isBlank()) h = "Colonne" + (i + 1);
            String base = h;
            int dup = 2;
            while (!names.add(h.toLowerCase(Locale.ROOT))) h = base + dup++;
            scan.headerNames.add(h);
        }
        // l'en-tête doit porter exactement les noms du tableau : on le réécrit en texte en ligne
        StringBuilder hdr = new StringBuilder("<row r=\"1\"");
        Matcher attrsM = Pattern.compile("^<row r=\"1\"([^>]*)>").matcher(scan.headerRowXml);
        hdr.append(attrsM.find() ? attrsM.group(1) : "").append('>');
        Map<Integer, String> headerStyles = new HashMap<>();
        Matcher cm = Pattern.compile("<c r=\"([A-Z]+)1\"(?: s=\"(\\d+)\")?").matcher(scan.headerRowXml);
        while (cm.find()) if (cm.group(2) != null) headerStyles.put(colIndex(cm.group(1)), cm.group(2));
        for (int i = 0; i < scan.headerNames.size(); i++) {
            int c = p.refCol0 + i;
            hdr.append("<c r=\"").append(col(c)).append("1\"");
            if (headerStyles.containsKey(c)) hdr.append(" s=\"").append(headerStyles.get(c)).append('"');
            hdr.append(" t=\"inlineStr\"><is><t xml:space=\"preserve\">").append(esc(scan.headerNames.get(i))).append("</t></is></c>");
        }
        scan.headerRowXml = hdr.append("</row>").toString();
        if (p.refCol0 != 0) throw new IllegalArgumentException("La source du TCD doit commencer en colonne A.");
        return scan;
    }

    // =====================================================================
    // XML DES NOUVELLES PARTIES
    // =====================================================================
    private static String sheetXml(SourceScan scan, Group g, String ref) {
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<worksheet xmlns=\"" + NS_MAIN + "\" xmlns:r=\"" + NS_REL + "\">"
                + "<dimension ref=\"" + ref + "\"/>"
                + "<sheetViews><sheetView workbookViewId=\"0\"><pane ySplit=\"1\" topLeftCell=\"A2\" activePane=\"bottomLeft\" state=\"frozen\"/>"
                + "<selection pane=\"bottomLeft\" activeCell=\"A2\" sqref=\"A2\"/></sheetView></sheetViews>"
                + (scan.sheetFormatPr.isEmpty() ? "<sheetFormatPr defaultRowHeight=\"15\"/>" : scan.sheetFormatPr)
                + scan.colsXml
                + "<sheetData>" + scan.headerRowXml + g.xml + "</sheetData>"
                + "<pageMargins left=\"0.7\" right=\"0.7\" top=\"0.75\" bottom=\"0.75\" header=\"0.3\" footer=\"0.3\"/>"
                + "<tableParts count=\"1\"><tablePart r:id=\"rId1\"/></tableParts>"
                + "</worksheet>";
    }

    private static String tableXml(int id, String name, String ref, List<String> headers) {
        StringBuilder cols = new StringBuilder();
        for (int i = 0; i < headers.size(); i++) {
            cols.append("<tableColumn id=\"").append(i + 1).append("\" name=\"").append(esc(headers.get(i))).append("\"/>");
        }
        return "<?xml version=\"1.0\" encoding=\"UTF-8\" standalone=\"yes\"?>"
                + "<table xmlns=\"" + NS_MAIN + "\" id=\"" + id + "\" name=\"" + name + "\" displayName=\"" + name
                + "\" ref=\"" + ref + "\" totalsRowShown=\"0\"><autoFilter ref=\"" + ref + "\"/>"
                + "<tableColumns count=\"" + headers.size() + "\">" + cols + "</tableColumns>"
                + "<tableStyleInfo name=\"TableStyleMedium2\" showFirstColumn=\"0\" showLastColumn=\"0\" showRowStripes=\"1\" showColumnStripes=\"0\"/>"
                + "</table>";
    }

    // =====================================================================
    // HELPERS
    // =====================================================================
    /** Regroupement insensible à la casse, comme le TCD d'Excel. */
    static String key(String s) {
        return s == null ? "" : s.toUpperCase(Locale.ROOT);
    }

    private static boolean isBlankLabel(String s) {
        String t = s.trim().toLowerCase(Locale.ROOT);
        return t.equals("(vide)") || t.equals("(blank)") || t.equals("(leer)") || t.equals("(vacío)");
    }

    /** Nom de feuille Excel : 31 caractères max, sans \ / ? * [ ] :, unique (insensible à la casse). */
    static String uniqueSheetName(String raw, Set<String> used) {
        String base = raw.replaceAll("[\\\\/?*\\[\\]:]", "-").replaceAll("[\\x00-\\x1F]", " ").trim();
        while (base.startsWith("'")) base = base.substring(1);
        while (base.endsWith("'")) base = base.substring(0, base.length() - 1);
        if (base.isBlank() || base.equalsIgnoreCase("history")) base = "Partenaire";
        if (base.length() > 31) base = base.substring(0, 31).trim();
        String name = base;
        int i = 2;
        while (used.contains(name.toLowerCase(Locale.ROOT))) {
            String suffix = " (" + i++ + ")";
            name = (base.length() + suffix.length() > 31 ? base.substring(0, 31 - suffix.length()).trim() : base) + suffix;
        }
        used.add(name.toLowerCase(Locale.ROOT));
        return name;
    }

    private static String uniquePart(String prefix, String ext, int n, Set<String> used) {
        String p = prefix + n + ext;
        int i = n;
        while (used.contains(p)) p = prefix + (++i) + "_" + n + ext;
        used.add(p);
        return p;
    }

    private String relPrefix(ZipFile zip) throws IOException {
        String head = new String(read(zip, "xl/workbook.xml"), StandardCharsets.UTF_8);
        Matcher m = Pattern.compile("xmlns:(\\w+)=\"" + Pattern.quote(NS_REL) + "\"").matcher(head);
        if (!m.find()) throw new IllegalArgumentException("Classeur Excel non reconnu (workbook.xml).");
        return m.group(1);
    }

    private static String rels(String partPath) {
        int slash = partPath.lastIndexOf('/');
        return partPath.substring(0, slash + 1) + "_rels/" + partPath.substring(slash + 1) + ".rels";
    }

    /** Relations d'une partie : Id → chemin complet dans le paquet. */
    private Map<String, String> rels(ZipFile zip, String relsPath) throws Exception {
        Map<String, String> out = new HashMap<>();
        ZipEntry e = zip.getEntry(relsPath);
        if (e == null) return out;
        String baseDir = relsPath.substring(0, relsPath.indexOf("_rels/"));
        Document d = dom(zip, relsPath);
        NodeList list = d.getElementsByTagNameNS(NS_PKG_REL, "Relationship");
        for (int i = 0; i < list.getLength(); i++) {
            Element r = (Element) list.item(i);
            if ("External".equals(r.getAttribute("TargetMode"))) continue;
            out.put(r.getAttribute("Id"), resolve(baseDir, r.getAttribute("Target")));
        }
        return out;
    }

    private static String resolve(String baseDir, String target) {
        if (target.startsWith("/")) return target.substring(1);
        Deque<String> parts = new ArrayDeque<>();
        for (String s : (baseDir + target).split("/")) {
            if (s.isEmpty() || s.equals(".")) continue;
            if (s.equals("..")) { if (!parts.isEmpty()) parts.removeLast(); }
            else parts.addLast(s);
        }
        return String.join("/", parts);
    }

    private List<String> sharedStrings(ZipFile zip) throws Exception {
        List<String> out = new ArrayList<>();
        ZipEntry e = zip.getEntry("xl/sharedStrings.xml");
        if (e == null) return out;
        try (InputStream in = zip.getInputStream(e)) {
            XMLStreamReader x = stax(in);
            StringBuilder cur = null;
            int rph = 0;
            while (x.hasNext()) {
                int ev = x.next();
                if (ev == XMLStreamConstants.START_ELEMENT) {
                    switch (x.getLocalName()) {
                        case "si" -> cur = new StringBuilder();
                        case "rPh" -> rph++;
                        case "t" -> { String t = x.getElementText(); if (cur != null && rph == 0) cur.append(t); }
                        default -> { }
                    }
                } else if (ev == XMLStreamConstants.END_ELEMENT) {
                    if ("si".equals(x.getLocalName()) && cur != null) { out.add(cur.toString()); cur = null; }
                    else if ("rPh".equals(x.getLocalName())) rph--;
                }
            }
        }
        return out;
    }

    private static String cellText(XMLStreamReader x, List<String> sst) throws Exception {
        String type = x.getAttributeValue(null, "t");
        String v = null;
        StringBuilder inline = null;
        int depth = 1;
        while (depth > 0 && x.hasNext()) {
            int ev = x.next();
            if (ev == XMLStreamConstants.START_ELEMENT) {
                depth++;
                if ("v".equals(x.getLocalName())) { v = x.getElementText(); depth--; }
                else if ("t".equals(x.getLocalName())) { if (inline == null) inline = new StringBuilder(); inline.append(x.getElementText()); depth--; }
            } else if (ev == XMLStreamConstants.END_ELEMENT) depth--;
        }
        if ("s".equals(type)) return v == null ? null : sstGet(sst, v);
        if ("inlineStr".equals(type)) return inline == null ? null : inline.toString();
        return v;
    }

    private static String sstGet(List<String> sst, String idx) {
        int i = parseInt(idx);
        return i >= 0 && i < sst.size() ? sst.get(i) : "";
    }

    private static void skipElement(XMLStreamReader x) throws Exception {
        int depth = 1;
        while (depth > 0 && x.hasNext()) {
            int ev = x.next();
            if (ev == XMLStreamConstants.START_ELEMENT) depth++;
            else if (ev == XMLStreamConstants.END_ELEMENT) depth--;
        }
    }

    private static String attrs(XMLStreamReader x, Set<String> skip) {
        StringBuilder sb = new StringBuilder();
        for (int i = 0; i < x.getAttributeCount(); i++) {
            String prefix = x.getAttributePrefix(i);
            if (prefix != null && !prefix.isEmpty()) continue; // attributs d'extension (x14ac:…)
            String n = x.getAttributeLocalName(i);
            if (skip.contains(n)) continue;
            sb.append(' ').append(n).append("=\"").append(esc(x.getAttributeValue(i))).append('"');
        }
        return sb.toString();
    }

    private static XMLStreamReader stax(InputStream in) throws Exception {
        XMLInputFactory f = XMLInputFactory.newFactory();
        f.setProperty(XMLInputFactory.SUPPORT_DTD, false);
        f.setProperty(XMLInputFactory.IS_SUPPORTING_EXTERNAL_ENTITIES, false);
        return f.createXMLStreamReader(in, "UTF-8");
    }

    private static Document dom(ZipFile zip, String path) throws Exception {
        ZipEntry e = zip.getEntry(path);
        if (e == null) throw new IllegalArgumentException("Partie Excel manquante : " + path);
        DocumentBuilderFactory f = DocumentBuilderFactory.newInstance();
        f.setNamespaceAware(true);
        f.setFeature(XMLConstants.FEATURE_SECURE_PROCESSING, true);
        f.setFeature("http://apache.org/xml/features/disallow-doctype-decl", true);
        try (InputStream in = zip.getInputStream(e)) {
            return f.newDocumentBuilder().parse(in);
        }
    }

    private static byte[] read(ZipFile zip, String path) throws IOException {
        ZipEntry e = zip.getEntry(path);
        if (e == null) throw new IllegalArgumentException("Partie Excel manquante : " + path);
        try (InputStream in = zip.getInputStream(e)) { return in.readAllBytes(); }
    }

    private static String readHead(ZipFile zip, ZipEntry e, int max) throws IOException {
        try (InputStream in = zip.getInputStream(e)) { return new String(in.readNBytes(max), StandardCharsets.UTF_8); }
    }

    /** "A3:B111" → {col0, row0, colN, rowN} (colonnes 0-based). */
    private static int[] range(String ref) {
        String[] p = ref.replace("$", "").split(":");
        int[] a = cellRef(p[0]);
        int[] b = p.length > 1 ? cellRef(p[1]) : a;
        return new int[]{a[0], a[1], b[0], b[1]};
    }

    private static int[] cellRef(String ref) {
        Matcher m = CELL_REF.matcher(ref.replace("$", ""));
        if (!m.matches()) return new int[]{-1, -1};
        return new int[]{colIndex(m.group(1)), Integer.parseInt(m.group(2))};
    }

    private static int colIndex(String letters) {
        int n = 0;
        for (char c : letters.toCharArray()) n = n * 26 + (c - 'A' + 1);
        return n - 1;
    }

    static String col(int idx) {
        StringBuilder sb = new StringBuilder();
        int n = idx + 1;
        while (n > 0) { int r = (n - 1) % 26; sb.insert(0, (char) ('A' + r)); n = (n - 1) / 26; }
        return sb.toString();
    }

    private static String esc(String s) {
        StringBuilder sb = new StringBuilder(s.length() + 8);
        for (int i = 0; i < s.length(); i++) {
            char c = s.charAt(i);
            switch (c) {
                case '&' -> sb.append("&amp;");
                case '<' -> sb.append("&lt;");
                case '>' -> sb.append("&gt;");
                case '"' -> sb.append("&quot;");
                default -> { if (c >= 0x20 || c == '\t' || c == '\n' || c == '\r') sb.append(c); }
            }
        }
        return sb.toString();
    }

    private static int parseInt(String s) {
        try { return Integer.parseInt(s.trim()); } catch (Exception e) { return 0; }
    }

    private static double parseDoubleOrZero(String s) {
        Double d = parseDoubleOrNull(s);
        return d == null ? 0 : d;
    }

    private static Double parseDoubleOrNull(String s) {
        if (s == null || s.isBlank()) return null;
        try { return Double.parseDouble(s.trim().replace(",", ".")); } catch (Exception e) { return null; }
    }

    private static double round2(double d) {
        return Math.round(d * 100.0) / 100.0;
    }
}
