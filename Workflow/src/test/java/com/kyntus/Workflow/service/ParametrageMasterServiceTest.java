package com.kyntus.Workflow.service;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ParametrageMasterServiceTest {

    private final ParametrageMasterService engine = new ParametrageMasterService(
            new InstParametrageService(), new MesParametrageService(), new MatParametrageService(),
            new LogistiqueParametrageService(), new SupportParametrageService());

    private static final String[] HEADERS = {
            "idIntervention", "Action", "INST", "Type installation", "typeIntervention", "typeRaccordement ",
            "estZoneComplexe", "estPreAppel", "MES", "estMiseEnService", "estBranchement", "estDiagnosticWifi",
            "estDiagnosticInternet", "estDiagnosticTelephone", "estDiagnosticTv", "LOGISTIQUE", "nombreRepeteursPoses"};

    private static MockMultipartFile file(String sheetName, Object[]... rows) throws Exception {
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            if (!"Feuil1".equals(sheetName)) wb.createSheet("Autre"); // Feuil1 pas en 1re position
            Sheet s = wb.createSheet(sheetName);
            Row h = s.createRow(0);
            for (int i = 0; i < HEADERS.length; i++) h.createCell(i).setCellValue(HEADERS[i]);
            for (int r = 0; r < rows.length; r++) {
                Row row = s.createRow(r + 1);
                for (int i = 0; i < rows[r].length; i++) {
                    Object v = rows[r][i];
                    if (v instanceof Number n) row.createCell(i).setCellValue(n.doubleValue());
                    else if (v != null) row.createCell(i).setCellValue(v.toString());
                }
            }
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            return new MockMultipartFile("file", "in.xlsx", null, out.toByteArray());
        }
    }

    /** ligne de sortie → { en-tête : valeur texte } */
    private static Map<String, String> row(byte[] bytes, int r) throws Exception {
        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(bytes))) {
            Sheet s = wb.getSheet("Resultat_Parametrage");
            Row h = s.getRow(0), row = s.getRow(r);
            Map<String, String> m = new HashMap<>();
            DataFormatter f = new DataFormatter();
            for (int i = 0; i < h.getLastCellNum(); i++) m.put(h.getCell(i).getStringCellValue().trim(), f.formatCellValue(row.getCell(i)));
            return m;
        }
    }

    private static Object[] line(String id, String action, Object inst, String typeInst, Object mes, Object log) {
        return new Object[]{id, action, inst, typeInst, "", "", "false", "false", mes, "false", "false", "false",
                "false", "false", "false", log, 0};
    }

    @Test
    void tisseoGrille() throws Exception {
        var in = file("Feuil1",
                line("LOR-0015453523", "Contester", 545.65, "E2", 47.3, 28),     // aérien / MES 1P + diag / 2 répéteurs
                line("LOR-0015453524", "A contester", 93.25, "O : Construction de prise", 59.95, 14), // PLP / MES 3P + diag
                line("LOR-0015453525", "Contester", 477.61, "E1", 7, 0),          // façade E1 → brassage / branchement IAD
                line("LOR-0015453526", "Valider", 545.65, "E2", 47.3, 28),        // validé : rien ne bouge
                line("LOR-0015453527", "Contester", 303, "O", 20, 13));           // montants Kyntus : inconnus chez Tisseo
        var r = engine.process(in, ParametrageGrille.TISSEO);

        assertEquals(5, r.lignes());
        assertEquals(4, r.aContester());
        assertEquals(5, r.idsLor());
        assertEquals(2, r.prixInconnus()); // 303 (INST) + 20 (MES)

        var a = row(r.bytes(), 1);
        assertEquals("REPARATION", a.get("typeIntervention"));
        assertEquals("AERIEN", a.get("typeRaccordement"));
        assertEquals("false", a.get("estZoneComplexe")); // pas déduit chez Tisseo
        assertEquals("true", a.get("estMiseEnService"));
        assertEquals("true", a.get("estDiagnosticWifi"));
        assertEquals("true", a.get("estDiagnosticInternet"));
        assertEquals("2", a.get("nombreRepeteursPoses"));

        var b = row(r.bytes(), 2);
        assertEquals("PLP", b.get("typeIntervention"));
        assertEquals("EXISTANTE", b.get("typeRaccordement"));
        assertEquals("true", b.get("estDiagnosticTelephone"));
        assertEquals("true", b.get("estDiagnosticTv"));
        assertEquals("1", b.get("nombreRepeteursPoses"));

        var c = row(r.bytes(), 3);
        assertEquals("BRASSAGE_PM", c.get("typeIntervention"));
        assertEquals("BRASSAGE_PM", c.get("typeRaccordement"));
        assertEquals("true", c.get("estBranchement"));

        var d = row(r.bytes(), 4);
        assertEquals("", d.get("typeIntervention"));
        assertEquals("0", d.get("nombreRepeteursPoses"));

        var e = row(r.bytes(), 5);
        assertEquals("", e.get("typeRaccordement")); // 303 n'est pas un montant Tisseo
        assertEquals("0", e.get("nombreRepeteursPoses")); // 13 n'est pas un multiple de 14
    }

    @Test
    void kyntusInchange() throws Exception {
        var in = file("Feuil1",
                line("EPS-1", "Contester", 351.9, "O", 30, 26),
                line("EPS-2", "Contester", 48, "", 0, 0),
                line("EPS-3", "Contester", 545.65, "E2", 47.3, 28));  // montants Tisseo : inconnus chez Kyntus
        var r = engine.process(in, ParametrageGrille.KYNTUS);
        assertEquals(3, r.idsEps());
        var a = row(r.bytes(), 1);
        assertEquals("RACCORDEMENT", a.get("typeIntervention"));
        assertEquals("AERIEN", a.get("typeRaccordement"));
        assertEquals("true", a.get("estZoneComplexe"));
        assertEquals("true", a.get("estPreAppel"));
        assertEquals("true", a.get("estDiagnosticWifi"));
        assertEquals("2", a.get("nombreRepeteursPoses"));
        assertEquals("BRASSAGE_PM", row(r.bytes(), 2).get("typeIntervention"));
        assertEquals("", row(r.bytes(), 3).get("typeRaccordement"));
        assertEquals(2, r.prixInconnus());
        assertTrue(r.cellulesModifiees() > 0);
        assertEquals(3, r.lignesModifiees()); // EPS-3 : 28 € > 26 → 2 répéteurs (règle Kyntus historique)
    }

    @Test
    void feuil1EstChoisieEtActionObligatoire() throws Exception {
        var r = engine.process(file("Feuil1", line("EPS-9", "Contester", 67, "O", 0, 0)), ParametrageGrille.KYNTUS);
        assertEquals("Feuil1", r.feuille());
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            wb.createSheet("Feuil1").createRow(0).createCell(0).setCellValue("idIntervention");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            var bad = new MockMultipartFile("file", "x.xlsx", null, out.toByteArray());
            assertThrows(IllegalArgumentException.class, () -> engine.process(bad, ParametrageGrille.KYNTUS));
        }
    }
}
