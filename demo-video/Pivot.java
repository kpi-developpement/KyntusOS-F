import java.io.*; import java.util.*; import org.apache.poi.xssf.usermodel.*; import org.apache.poi.ss.usermodel.*; import org.apache.poi.ss.util.*; import org.apache.poi.ss.SpreadsheetVersion; import com.fasterxml.jackson.databind.*;
public class Pivot { public static void main(String[] a) throws Exception {
  JsonNode d = new ObjectMapper().readTree(new File(a[0])); XSSFWorkbook wb = new XSSFWorkbook(); XSSFSheet s = wb.createSheet("VENTIL");
  for (int r = 0; r < d.size(); r++) { Row row = s.createRow(r); for (int c = 0; c < d.get(r).size(); c++) { JsonNode v = d.get(r).get(c); if (v.isNumber()) row.createCell(c).setCellValue(v.asDouble()); else row.createCell(c).setCellValue(v.asText()); } }
  XSSFPivotTable p = wb.createSheet("TCD").createPivotTable(new AreaReference("A1:F" + d.size(), SpreadsheetVersion.EXCEL2007), new CellReference("A3"), s);
  p.addRowLabel(1); p.addColumnLabel(DataConsolidateFunction.SUM, 5, "Somme de Mt SST"); try (FileOutputStream o = new FileOutputStream(a[1])) { wb.write(o); } } }
