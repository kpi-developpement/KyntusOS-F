package com.kyntus.Workflow.service.contestation;

import org.apache.poi.ss.usermodel.*;
import org.apache.poi.xssf.usermodel.XSSFWorkbook;
import org.junit.jupiter.api.Test;
import org.springframework.mock.web.MockMultipartFile;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.HashMap;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

class ContestationServiceTest {

    private static Map<String, Object> row(String a3, String kx, String pose, String photo, String sous, String com) {
        Map<String, Object> r = new HashMap<>();
        r.put("A3_FIN_CMD", a3);
        r.put("KX", kx);
        r.put("C1_NOK_POSE", pose);
        r.put("C1_PHOTO", photo);
        r.put("sousCategorieControlePhoto", sous);
        r.put("Commentaire Bytel", com);
        return r;
    }

    @Test
    void nokDechSeul() {
        var d = ContestationService.decide(row("NOK_DECH", "OK", "OK", "", "OK", "0"), 0);
        assertEquals("NOK_DECH", d.anomalie());
        assertEquals("Contestable - Hors NOK_DECH", d.commentaire());
        assertEquals("Contester", d.action());
        assertTrue(d.nokDech());
    }

    @Test
    void nokDechAvecInitExist() {
        var d = ContestationService.decide(row("NOK_DECH", "OK", "NOK_INIT_EXIST", "OK", "OK",
                "Avancement automatique de l'intervention"), 0);
        assertEquals("NOK_DECH / NOK_INIT_EXIST", d.anomalie());
        assertEquals("Contestable - Hors NOK_DECH / OK_INIT_EXIST", d.commentaire());
        assertTrue(d.nokDech());
    }

    @Test
    void nokDechAvecEmut() {
        var d = ContestationService.decide(row("NOK_DECH", "NOK_EMUT", "OK", "OK", "OK", ""), 0);
        assertEquals("NOK_DECH / NOK_EMUT", d.anomalie());
        assertEquals("Contestable - Hors NOK_DECH / OK_EMUT", d.commentaire());
    }

    @Test
    void nokDechAvecAutreNokOuCommentaire() {
        var autre = ContestationService.decide(row("NOK_DECH", "NOK_PHOTO", "OK", "OK", "OK", "0"), 0);
        assertFalse(autre.nokDech());
        assertEquals("NOK_PHOTO", autre.anomalie());
        var com = ContestationService.decide(row("NOK_DECH", "OK", "OK", "OK", "OK", "Refus client"), 0);
        assertFalse(com.nokDech());
        assertEquals("Refus client", com.anomalie());
    }

    @Test
    void tvcRegles() {
        Map<String, Object> fac = Map.of("TVC", "FAC");
        Map<String, Object> vf = Map.of("ETAT VF", "OK");
        assertEquals("NOK", ContestationService.tvc(0, null, vf, fac));
        assertEquals("TVC NOK ( Typologie )", ContestationService.tvc(80,
                Map.of("Type d'installation validé par la CA", "E2"), vf, fac));
        assertEquals("TVC NOK ( Typologie )", ContestationService.tvc(0,
                Map.of("Typologie PBO-PTO déclarée par le technicien", "Immeuble"), vf, fac));
        assertEquals("OK", ContestationService.tvc(80, Map.of("Type d'installation validé par la CA", "P1"), vf, fac));
        assertEquals("FAC", ContestationService.tvc(80, null, null, fac));
        assertTrue(ContestationService.isTypologieInstall("O"));
        assertFalse(ContestationService.isTypologieInstall("Other"));
    }

    private static MockMultipartFile xlsx(String name, String[] header, Object[]... rows) throws Exception {
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            Sheet s = wb.createSheet();
            Row h = s.createRow(0);
            for (int i = 0; i < header.length; i++) h.createCell(i).setCellValue(header[i]);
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
            return new MockMultipartFile(name, name + ".xlsx", null, out.toByteArray());
        }
    }

    @Test
    void generationTisseoComplete() throws Exception {
        var global = xlsx("global",
                new String[]{"idIntervention", "etat", "Commentaire Bytel", "A3_FIN_CMD", "KX", "C1_NOK_POSE", "C1_PHOTO",
                        "sousCategorieControlePhoto", "periode", "INSTALLATION", "MATERIEL", "SUPPORT", "TOTAL"},
                new Object[]{"LOR-0015453523", "EN_ATTENTE_VALIDATION_PARTENAIRE", "0", "NOK_DECH", "OK", "OK", "OK", "OK", "2026-M10", 50, 1, 9, 60},
                new Object[]{"LOR-0015453524", "EN_ATTENTE_VALIDATION_PARTENAIRE", "", "OK", "OK", "OK", "OK", "OK", "2026-M10", 80, 0, 0, 80});
        var facture = xlsx("facture", new String[]{"idIntervention", "INST", "MATERIEL", "SUPPORT", "TOTAL"},
                new Object[]{"LOR-0015453523", 70, 2, 5, 77},
                new Object[]{"LOR-0015453524", 0, 0, 0, 0});
        var etatVf = xlsx("vf", new String[]{"EPS", "ETAT VF (OK ou NOK)"},
                new Object[]{"LOR-0015453523", "OK"});

        var r = new ContestationService().generate(global, facture, null, etatVf, ContestationService.TYPE_TISSEO);
        assertEquals(2, r.lignes());
        assertEquals(1, r.nokDech());

        try (Workbook wb = new XSSFWorkbook(new ByteArrayInputStream(r.bytes()))) {
            Sheet s = wb.getSheetAt(0);
            Map<String, Integer> col = new HashMap<>();
            Row h = s.getRow(0);
            for (Cell c : h) col.putIfAbsent(c.getStringCellValue(), c.getColumnIndex());
            Row dech = s.getRow(1);
            assertEquals("LOR-0015453523", dech.getCell(0).getStringCellValue());
            assertEquals("NOK_DECH", dech.getCell(4).getStringCellValue());
            assertEquals("Contestable - Hors NOK_DECH", dech.getCell(12).getStringCellValue());
            assertEquals("Contester", dech.getCell(13).getStringCellValue());
            assertEquals("OK", dech.getCell(col.get("TVC")).getStringCellValue());
            // Bloc 3 (vert) : AL..AQ = INST, MES, MATERIEL, SUPPORT, ...
            int b3 = col.get("TVC") + 1;
            assertEquals(67.0, dech.getCell(b3).getNumericCellValue(), 1e-9);
            assertEquals(1.46, dech.getCell(b3 + 2).getNumericCellValue(), 1e-9);
            assertEquals(0.0, dech.getCell(b3 + 3).getNumericCellValue(), 1e-9);
            // Total facture = 0 -> TVC NOK
            assertEquals("NOK", s.getRow(2).getCell(col.get("TVC")).getStringCellValue());
        }
    }
}
