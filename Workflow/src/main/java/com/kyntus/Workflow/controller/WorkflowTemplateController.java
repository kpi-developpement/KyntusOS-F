package com.kyntus.Workflow.controller;

import com.kyntus.Workflow.dto.WorkflowTemplateDto;
import com.kyntus.Workflow.model.WorkflowTemplate;
import com.kyntus.Workflow.repository.TaskRepository;
import com.kyntus.Workflow.service.WorkflowTemplateService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.ArrayList;
import java.util.HashMap;
import java.util.HashSet;
import java.util.LinkedHashMap;
import java.util.Map;
import java.util.List;
import java.util.Set;

@RestController
@RequestMapping("/api/templates")
// 🔥 THE CORS FIX: 7iydna "*" w zedna l-port dyal Next.js (3000) w allowCredentials 🔥
public class WorkflowTemplateController {

    private final WorkflowTemplateService templateService;
    private final TaskRepository taskRepository;

    public WorkflowTemplateController(WorkflowTemplateService templateService, TaskRepository taskRepository) {
        this.templateService = templateService;
        this.taskRepository = taskRepository;
    }

    // ========================================================================
    // GET /api/templates/pilot/{userId} : les missions du BOARD pilote.
    //  - seulement celles où le pilote a des tâches (ou dont il est propriétaire)
    //  - sans celles où tout est validé par l'admin
    //  - avec les compteurs : total, à faire, en cours, terminé, validé
    // ========================================================================
    @GetMapping("/pilot/{userId}")
    public ResponseEntity<List<Map<String, Object>>> getPilotMissions(@PathVariable Long userId) {
        Map<Long, long[]> stats = new HashMap<>();
        for (Object[] r : taskRepository.findMissionStatsForPilot(userId, TaskRepository.ADMIN_LOCKED_STATUSES)) {
            long total = num(r[1]), validated = num(r[2]), done = num(r[3]), progress = num(r[4]);
            stats.put(((Number) r[0]).longValue(), new long[]{total, Math.max(0, total - validated - done - progress), progress, done, validated});
        }
        List<Map<String, Object>> out = new ArrayList<>();
        for (WorkflowTemplate t : templateService.getAllTemplates()) {
            long[] s = stats.get(t.getId());
            boolean owned = userId.equals(t.getUserId());
            if (s == null && !owned) continue;              // aucune tâche pour ce pilote
            if (s != null && s[0] > 0 && s[4] == s[0]) continue; // tout validé par l'admin
            Map<String, Object> m = new LinkedHashMap<>();
            m.put("id", t.getId());
            m.put("name", t.getName());
            m.put("description", t.getDescription());
            m.put("userId", t.getUserId());
            m.put("fields", t.getFields());
            m.put("total", s == null ? 0 : s[0]);
            m.put("todo", s == null ? 0 : s[1]);
            m.put("inProgress", s == null ? 0 : s[2]);
            m.put("done", s == null ? 0 : s[3]);
            m.put("validated", s == null ? 0 : s[4]);
            out.add(m);
        }
        return ResponseEntity.ok(out);
    }

    private static long num(Object o) {
        return o instanceof Number n ? n.longValue() : 0L;
    }

    // ========================================================================
    // GET: Kay-jib l-Missions dyal l-Pilote
    // ========================================================================
    @GetMapping
    public ResponseEntity<List<WorkflowTemplate>> getTemplates(
            @RequestParam(required = false) Long userId,
            @RequestParam(required = false, defaultValue = "false") boolean hideCompleted) {
        if (userId != null) {
            // Sifet ghir l-Missions dyal had l-Pilote
            List<WorkflowTemplate> list = templateService.getTemplatesByUserId(userId);
            if (hideCompleted) {
                // Mission salat (kolchi validé par l'admin) -> ma-b9atch tban l-pilote
                Set<Long> done = new HashSet<>(taskRepository.findFullyValidatedTemplateIds(
                        userId, TaskRepository.ADMIN_LOCKED_STATUSES));
                if (!done.isEmpty()) {
                    list = list.stream().filter(t -> !done.contains(t.getId())).toList();
                }
            }
            return ResponseEntity.ok(list);
        }
        // Sifet kolchi (Ila kan admin awla ma-khtar walo)
        return ResponseEntity.ok(templateService.getAllTemplates());
    }

    // ========================================================================
    // POST: L-Création dyal Template Jdid
    // ========================================================================
    @PostMapping
    public ResponseEntity<WorkflowTemplate> create(@RequestBody WorkflowTemplateDto dto) {
        return ResponseEntity.ok(templateService.createTemplate(dto));
    }
}