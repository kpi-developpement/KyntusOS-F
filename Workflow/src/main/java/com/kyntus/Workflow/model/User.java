package com.kyntus.Workflow.model;

import com.fasterxml.jackson.annotation.JsonIgnore;
import com.fasterxml.jackson.annotation.JsonProperty;
import jakarta.persistence.*;
import lombok.Data;
import org.hibernate.annotations.JdbcTypeCode;
import org.hibernate.type.SqlTypes;

import java.util.Map;

@Entity
@Data
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(unique = true, nullable = false)
    private String username;

    // Jamais renvoyé au navigateur (login, liste des pilotes, assignee des tâches…)
    @JsonProperty(access = JsonProperty.Access.WRITE_ONLY)
    private String password;

    @Enumerated(EnumType.STRING)
    private Role role;

    private boolean active = true;

    private int errorCount = 0;

    // --- 🔥 GAMIFICATION : BONUS/MALUS ---
    // Points ajoutés ou retirés manuellement par l'admin (VAR)
    private int manualPoints = 0;

    // --- 🔥 THE MASTER KEY : GRANULAR ACCESS CONTROL 🔥 ---
    // JSONB: kay-khellik t-zidi ay service bghiti f l-futur bla ma t-qiss l-Base de données
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Boolean> permissions;

    // --- PRÉFÉRENCES DU PILOTE (ex : ordre des colonnes du board) ---
    // Lues / écrites uniquement via /api/users/{id}/preferences : jamais dans les autres réponses.
    @JsonIgnore
    @JdbcTypeCode(SqlTypes.JSON)
    @Column(columnDefinition = "jsonb")
    private Map<String, Object> preferences;
}