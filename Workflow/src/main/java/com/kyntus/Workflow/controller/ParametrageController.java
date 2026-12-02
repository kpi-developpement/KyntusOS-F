package com.kyntus.Workflow.controller;

import com.kyntus.Workflow.service.ParametrageGrille;
import com.kyntus.Workflow.service.ParametrageMasterService;
import org.apache.poi.util.IOUtils;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;
import org.springframework.web.multipart.MultipartFile;

import java.nio.charset.StandardCharsets;

@RestController
@RequestMapping("/api/parametrage")
public class ParametrageController {

    private final ParametrageMasterService parametrageMasterService;

    public ParametrageController(ParametrageMasterService parametrageMasterService) {
        this.parametrageMasterService = parametrageMasterService;
    }

    // 🚀 L'ENDPOINT DE DECLENCHEMENT DU MOTEUR DE PARAMETRAGE 🚀
    // typeFacture = KYNTUS (défaut) ou TISSEO : choisit la grille de prix.
    @PostMapping("/process")
    public ResponseEntity<byte[]> processParametrage(
            @RequestParam("file") MultipartFile file,
            @RequestParam(value = "typeFacture", required = false, defaultValue = "KYNTUS") String typeFacture) {
        try {
            IOUtils.setByteArrayMaxOverride(300_000_000);
            long t0 = System.currentTimeMillis();
            ParametrageGrille grille = ParametrageGrille.of(typeFacture);
            ParametrageMasterService.Result r = parametrageMasterService.process(file, grille);
            System.out.println("⚙️ [PARAMETRAGE " + grille + "] " + r.lignes() + " lignes, "
                    + r.cellulesModifiees() + " cellules modifiées en " + (System.currentTimeMillis() - t0) + " ms");

            HttpHeaders headers = new HttpHeaders();
            headers.setContentType(MediaType.parseMediaType("application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"));
            headers.setContentDispositionFormData("attachment",
                    "Resultat_Parametrage_" + (grille == ParametrageGrille.TISSEO ? "Tisseo" : "Kyntus") + ".xlsx");
            headers.add("X-Parametrage-Stats", r.statsHeader());
            headers.add(HttpHeaders.ACCESS_CONTROL_EXPOSE_HEADERS, "X-Parametrage-Stats, Content-Disposition");
            return new ResponseEntity<>(r.bytes(), headers, HttpStatus.OK);
        } catch (IllegalArgumentException e) {
            return error(HttpStatus.BAD_REQUEST, e.getMessage());
        } catch (Exception e) {
            e.printStackTrace();
            return error(HttpStatus.INTERNAL_SERVER_ERROR,
                    "Lecture du fichier impossible : " + (e.getMessage() == null ? e.getClass().getSimpleName() : e.getMessage()));
        }
    }

    private static ResponseEntity<byte[]> error(HttpStatus status, String msg) {
        String safe = msg == null ? "" : msg.replace("\\", "\\\\").replace("\"", "\\\"").replaceAll("[\\r\\n\\t]", " ");
        HttpHeaders h = new HttpHeaders();
        h.setContentType(MediaType.APPLICATION_JSON);
        return new ResponseEntity<>(("{\"error\":\"" + safe + "\",\"status\":" + status.value() + "}")
                .getBytes(StandardCharsets.UTF_8), h, status);
    }
}
