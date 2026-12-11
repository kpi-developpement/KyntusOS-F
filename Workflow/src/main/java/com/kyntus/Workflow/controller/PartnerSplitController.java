package com.kyntus.Workflow.controller;

import com.kyntus.Workflow.service.partner.PartnerSplitService;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.util.Base64;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/**
 * 🧩 DÉTAIL PARTENAIRES : une feuille par partenaire du TCD (= double-clic sur chaque valeur),
 * renvoie le classeur complet.
 */
@RestController
@RequestMapping("/api/partenaires")
public class PartnerSplitController {

    private final PartnerSplitService service;
    private final Semaphore slot = new Semaphore(2, true);

    public PartnerSplitController(PartnerSplitService service) {
        this.service = service;
    }

    @PostMapping("/split")
    public ResponseEntity<byte[]> split(@RequestParam("file") MultipartFile file) {
        String original = file.getOriginalFilename() == null ? "Classeur.xlsx" : file.getOriginalFilename();
        if (!original.toLowerCase().endsWith(".xlsx") && !original.toLowerCase().endsWith(".xlsm")) {
            return error(HttpStatus.BAD_REQUEST, "Format non pris en charge : déposez un fichier .xlsx (le TCD doit être enregistré dedans).");
        }
        boolean acquired = false;
        try {
            acquired = slot.tryAcquire(3, TimeUnit.MINUTES);
            if (!acquired) return error(HttpStatus.TOO_MANY_REQUESTS, "Serveur occupé, réessayez dans un instant.");
            long t0 = System.currentTimeMillis();
            PartnerSplitService.Result r = service.split(file.getInputStream());
            long ms = System.currentTimeMillis() - t0;
            System.out.println("🧩 [PARTENAIRES] " + r.sheets().size() + " feuilles, " + r.sourceRows() + " lignes en " + ms + " ms");

            // détail des feuilles pour la page : JSON compact en base64 (≈ 5 Ko pour 100 partenaires)
            StringBuilder json = new StringBuilder("[");
            for (int i = 0; i < r.sheets().size(); i++) {
                var s = r.sheets().get(i);
                if (i > 0) json.append(',');
                json.append("[\"").append(jsonEsc(s.partner())).append("\",\"").append(jsonEsc(s.sheetName())).append("\",")
                        .append(s.rows()).append(',').append(s.total()).append(',').append(s.tcdValue() == null ? "null" : s.tcdValue()).append(']');
            }
            json.append(']');
            String base = original.replaceAll("(?i)\\.xls[xm]$", "");
            String outName = base + " - par partenaire.xlsx";

            HttpHeaders h = new HttpHeaders();
            h.setContentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
            h.setContentDisposition(org.springframework.http.ContentDisposition.attachment().filename(outName, StandardCharsets.UTF_8).build());
            h.add("X-Split-Stats", "feuilles=" + r.sheets().size() + ";lignes=" + r.sourceRows() + ";ignorees=" + r.ignoredRows()
                    + ";ecarts=" + r.mismatches() + ";filtres=" + (r.pivotHasFilters() ? 1 : 0) + ";ms=" + ms);
            h.add("X-Split-Meta", Base64.getEncoder().encodeToString(("{\"tcd\":\"" + jsonEsc(r.pivotSheet()) + "\",\"source\":\""
                    + jsonEsc(r.sourceSheet()) + "\",\"champ\":\"" + jsonEsc(r.rowField()) + "\",\"valeur\":\"" + jsonEsc(r.dataField())
                    + "\"}").getBytes(StandardCharsets.UTF_8)));
            h.add("X-Split-Sheets", Base64.getEncoder().encodeToString(json.toString().getBytes(StandardCharsets.UTF_8)));
            h.add(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, "X-Split-Stats, X-Split-Meta, X-Split-Sheets, Content-Disposition");
            return new ResponseEntity<>(r.bytes(), h, HttpStatus.OK);
        } catch (IllegalArgumentException e) {
            return error(HttpStatus.BAD_REQUEST, e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return error(HttpStatus.SERVICE_UNAVAILABLE, "Traitement interrompu, réessayez.");
        } catch (Exception e) {
            e.printStackTrace();
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "Lecture du classeur impossible : "
                    + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
        } finally {
            if (acquired) slot.release();
        }
    }

    private static String jsonEsc(String s) {
        if (s == null) return "";
        StringBuilder sb = new StringBuilder();
        for (char c : s.toCharArray()) {
            switch (c) {
                case '"' -> sb.append("\\\"");
                case '\\' -> sb.append("\\\\");
                default -> { if (c < 0x20) sb.append(String.format("\\u%04x", (int) c)); else sb.append(c); }
            }
        }
        return sb.toString();
    }

    private static ResponseEntity<byte[]> error(HttpStatus status, String msg) {
        HttpHeaders h = new HttpHeaders();
        h.setContentType(MediaType.APPLICATION_JSON);
        return new ResponseEntity<>(("{\"error\":\"" + jsonEsc(msg) + "\",\"status\":" + status.value() + "}")
                .getBytes(StandardCharsets.UTF_8), h, status);
    }
}
