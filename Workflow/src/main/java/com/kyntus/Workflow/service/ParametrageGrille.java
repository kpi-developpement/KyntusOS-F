package com.kyntus.Workflow.service;

/**
 * Grille de prix utilisée pour « deviner » les paramètres à partir des montants.
 * Source : REGLES DE BASES PARAMETRAGE Kyntus - Tisseo (feuilles INST, MES, LOGISTIQUE ;
 * MAT, Support devis et SUPPORT sont identiques pour les deux grilles).
 */
public enum ParametrageGrille {
    KYNTUS,
    TISSEO;

    public static ParametrageGrille of(String value) {
        return value != null && value.trim().equalsIgnoreCase("TISSEO") ? TISSEO : KYNTUS;
    }
}
