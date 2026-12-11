package com.kyntus.Workflow.service.partner;

import org.apache.poi.ss.SpreadsheetVersion;
import org.apache.poi.ss.usermodel.*;
import org.apache.poi.ss.util.AreaReference;
import org.apache.poi.ss.util.CellReference;
import org.apache.poi.xssf.usermodel.*;
import org.junit.jupiter.api.Test;

import java.io.ByteArrayInputStream;
import java.io.ByteArrayOutputStream;
import java.util.HashSet;
import java.util.Set;

import static org.junit.jupiter.api.Assertions.*;

class PartnerSplitServiceTest {

    private static byte[] workbookWithPivot() throws Exception {
        try (XSSFWorkbook wb = new XSSFWorkbook()) {
            XSSFSheet src = wb.createSheet("VENTIL");
            String[] h = {"CODE_INTER", "PARTENAIRE", "Mt SST"};
            Row hr = src.createRow(0);
            for (int i = 0; i < h.length; i++) hr.createCell(i).setCellValue(h[i]);
            Object[][] rows = {
                    {"EPS-1", "ALPHA TELECOM", 100.5}, {"EPS-2", "BETA/FIBRE", 20.0}, {"EPS-3", "ALPHA TELECOM", 9.5},
                    {"EPS-4", "", 7.0}, {"EPS-5", "Beta/Fibre", -5.0}};
            for (int r = 0; r < rows.length; r++) {
                Row row = src.createRow(r + 1);
                row.createCell(0).setCellValue((String) rows[r][0]);
                if (!((String) rows[r][1]).isEmpty()) row.createCell(1).setCellValue((String) rows[r][1]);
                row.createCell(2).setCellValue((Double) rows[r][2]);
            }
            XSSFSheet tcd = wb.createSheet("TCD");
            XSSFPivotTable pt = tcd.createPivotTable(
                    new AreaReference("A1:C6", SpreadsheetVersion.EXCEL2007), new CellReference("A3"), src);
            pt.addRowLabel(1);
            pt.addColumnLabel(DataConsolidateFunction.SUM, 2, "Somme de Mt SST");
            ByteArrayOutputStream out = new ByteArrayOutputStream();
            wb.write(out);
            return out.toByteArray();
        }
    }

    @Test
    void uneFeuilleParPartenaireEtClasseurComplet() throws Exception {
        var r = new PartnerSplitService().split(new ByteArrayInputStream(workbookWithPivot()));
        assertEquals("TCD", r.pivotSheet());
        assertEquals("VENTIL", r.sourceSheet());
        assertEquals("PARTENAIRE", r.rowField());
        assertEquals(2, r.sheets().size());          // casse ignorée comme dans Excel, ligne vide ignorée
        assertEquals(4, r.sourceRows());
        assertEquals(1, r.ignoredRows());

        var alpha = r.sheets().stream().filter(s -> s.partner().equals("ALPHA TELECOM")).findFirst().orElseThrow();
        assertEquals(2, alpha.rows());
        assertEquals(110.0, alpha.total(), 1e-9);
        var beta = r.sheets().stream().filter(s -> s.partner().equalsIgnoreCase("BETA/FIBRE")).findFirst().orElseThrow();
        assertEquals("BETA-FIBRE", beta.sheetName());  // « / » interdit dans un nom de feuille
        assertEquals(15.0, beta.total(), 1e-9);

        try (XSSFWorkbook out = new XSSFWorkbook(new ByteArrayInputStream(r.bytes()))) {
            assertNotNull(out.getSheet("VENTIL"));
            assertNotNull(out.getSheet("TCD"));
            assertEquals(1, out.getSheet("TCD").getPivotTables().size()); // TCD conservé
            XSSFSheet a = out.getSheet("ALPHA TELECOM");
            assertEquals("CODE_INTER", a.getRow(0).getCell(0).getStringCellValue());
            assertEquals("EPS-3", a.getRow(2).getCell(0).getStringCellValue());
            assertEquals(9.5, a.getRow(2).getCell(2).getNumericCellValue(), 1e-9);
            assertEquals(1, a.getTables().size());
            assertEquals("A1:C3", a.getTables().get(0).getArea().formatAsString().replace("$", ""));
        }
    }

    @Test
    void nomsDeFeuilleValidesEtUniques() {
        Set<String> used = new HashSet<>(Set.of("tcd"));
        assertEquals("TCD (2)", PartnerSplitService.uniqueSheetName("TCD", used));
        String longName = "UN PARTENAIRE AU NOM VRAIMENT TRES TRES LONG";
        String a = PartnerSplitService.uniqueSheetName(longName, used);
        String b = PartnerSplitService.uniqueSheetName(longName, used);
        assertTrue(a.length() <= 31 && b.length() <= 31);
        assertNotEquals(a, b);
        assertEquals("A-B-C", PartnerSplitService.uniqueSheetName("A:B*C", used));
    }

    @Test
    void fichierInvalide() {
        assertThrows(IllegalArgumentException.class,
                () -> new PartnerSplitService().split(new ByteArrayInputStream("pas un excel".getBytes())));
    }
}
