package com.kyntus.Workflow.controller;

import com.kyntus.Workflow.dto.WorkflowTemplateDto;
import com.kyntus.Workflow.model.WorkflowTemplate;
import com.kyntus.Workflow.repository.TaskRepository;
import com.kyntus.Workflow.service.WorkflowTemplateService;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.*;

import java.util.HashSet;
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