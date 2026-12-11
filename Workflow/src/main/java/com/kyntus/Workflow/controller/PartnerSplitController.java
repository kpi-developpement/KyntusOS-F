package com.kyntus.Workflow.controller;

import com.kyntus.Workflow.service.partner.PartnerSplitService;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.util.*;
import java.util.concurrent.ConcurrentHashMap;
import java.util.concurrent.Semaphore;
import java.util.concurrent.TimeUnit;

/**
 * 🧩 DÉTAIL PARTENAIRES : une feuille par partenaire du TCD (= double-clic sur chaque valeur),
 * classeur complet renvoyé.
 *
 * En deux temps, pour ne jamais dépasser la taille maximale des en-têtes HTTP (8 Ko chez Tomcat) :
 *   1. POST /api/partenaires/split        → JSON (synthèse + liste des feuilles + id du fichier)
 *   2. GET  /api/partenaires/split/{id}   → le classeur (gardé 30 min sur le disque)
 */
@RestController
@RequestMapping("/api/partenaires")
public class PartnerSplitController {

    private static final long TTL_MS = 30 * 60 * 1000L;
    private static final int MAX_KEPT = 30;

    private record Stored(Path path, String fileName, long createdAt) { }

    private final PartnerSplitService service;
    private final Semaphore slot = new Semaphore(2, true);
    private final Map<String, Stored> results = new ConcurrentHashMap<>();

    public PartnerSplitController(PartnerSplitService service) {
        this.service = service;
    }

    @PostMapping("/split")
    public ResponseEntity<?> split(@RequestParam("file") MultipartFile file) {
        purge();
        String original = file.getOriginalFilename() == null ? "Classeur.xlsx" : file.getOriginalFilename();
        if (!original.toLowerCase(Locale.ROOT).endsWith(".xlsx") && !original.toLowerCase(Locale.ROOT).endsWith(".xlsm")) {
            return error(HttpStatus.BAD_REQUEST, "Format non pris en charge : déposez un fichier .xlsx (le TCD doit être enregistré dedans).");
        }
        boolean acquired = false;
        try {
            acquired = slot.tryAcquire(3, TimeUnit.MINUTES);
            if (!acquired) return error(HttpStatus.TOO_MANY_REQUESTS, "Serveur occupé, réessayez dans un instant.");
            long t0 = System.currentTimeMillis();
            PartnerSplitService.Result r = service.split(file.getInputStream());
            long ms = System.currentTimeMillis() - t0;

            String id = UUID.randomUUID().toString();
            Path out = Files.createTempFile("kx-partenaires-", ".xlsx");
            Files.write(out, r.bytes());
            String outName = original.replaceAll("(?i)\\.xls[xm]$", "") + " - par partenaire.xlsx";
            results.put(id, new Stored(out, outName, System.currentTimeMillis()));
            System.out.println("🧩 [PARTENAIRES] " + r.sheets().size() + " feuilles, " + r.sourceRows() + " lignes en " + ms + " ms");

            List<Map<String, Object>> sheets = new ArrayList<>();
            for (PartnerSplitService.PartnerSheet s : r.sheets()) {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("partenaire", s.partner());
                m.put("feuille", s.sheetName());
                m.put("lignes", s.rows());
                m.put("total", s.total());
                m.put("tcd", s.tcdValue());
                sheets.add(m);
            }
            Map<String, Object> body = new LinkedHashMap<>();
            body.put("id", id);
            body.put("fichier", outName);
            body.put("tcd", r.pivotSheet());
            body.put("source", r.sourceSheet());
            body.put("champ", r.rowField());
            body.put("valeur", r.dataField());
            body.put("lignes", r.sourceRows());
            body.put("ignorees", r.ignoredRows());
            body.put("ecarts", r.mismatches());
            body.put("filtres", r.pivotHasFilters());
            body.put("ms", ms);
            body.put("feuilles", sheets);
            return ResponseEntity.ok(body);
        } catch (IllegalArgumentException e) {
            return error(HttpStatus.BAD_REQUEST, e.getMessage());
        } catch (InterruptedException e) {
            Thread.currentThread().interrupt();
            return error(HttpStatus.SERVICE_UNAVAILABLE, "Traitement interrompu, réessayez.");
        } catch (OutOfMemoryError e) {
            return error(HttpStatus.INSUFFICIENT_STORAGE, "Classeur trop volumineux pour la mémoire du serveur.");
        } catch (Throwable e) {
            e.printStackTrace();
            return error(HttpStatus.INTERNAL_SERVER_ERROR, "Lecture du classeur impossible : "
                    + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
        } finally {
            if (acquired) slot.release();
        }
    }

    @GetMapping("/split/{id}")
    public ResponseEntity<?> download(@PathVariable String id) {
        purge();
        Stored s = results.get(id);
        if (s == null || !Files.exists(s.path())) {
            return error(HttpStatus.NOT_FOUND, "Fichier expiré : relancez le traitement.");
        }
        HttpHeaders h = new HttpHeaders();
        h.setContentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
        h.setContentDisposition(ContentDisposition.attachment().filename(s.fileName(), StandardCharsets.UTF_8).build());
        Resource body = new FileSystemResource(s.path());
        return new ResponseEntity<>(body, h, HttpStatus.OK);
    }

    /** Supprime les fichiers expirés (et les plus anciens au-delà de MAX_KEPT). */
    private void purge() {
        long now = System.currentTimeMillis();
        List<Map.Entry<String, Stored>> all = new ArrayList<>(results.entrySet());
        all.sort(Comparator.comparingLong(e -> e.getValue().createdAt()));
        int excess = all.size() - MAX_KEPT;
        for (Map.Entry<String, Stored> e : all) {
            if (now - e.getValue().createdAt() > TTL_MS || excess-- > 0) {
                results.remove(e.getKey());
                try { Files.deleteIfExists(e.getValue().path()); } catch (Exception ignored) { }
            }
        }
    }

    private static ResponseEntity<Map<String, Object>> error(HttpStatus status, String msg) {
        return ResponseEntity.status(status).contentType(MediaType.APPLICATION_JSON)
                .body(Map.of("error", msg == null ? "" : msg, "status", status.value()));
    }
}
