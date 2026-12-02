package com.kyntus.Workflow.service;

import org.springframework.stereotype.Service;
import java.util.HashMap;
import java.util.Map;

@Service
public class LogistiqueParametrageService {

    /**
     * 🚀 LE MOTEUR LOGIQUE POUR LA LOGISTIQUE 🚀
     * @param logistiquePrice Le montant trouvé dans la colonne LOGISTIQUE (ex: 0, 13, 26)
     * @param action L'Action prise par l'équipe ("Valide", "Contester"...)
     * @param currentRepeteurs Le nombre actuel de répéteurs dans le fichier
     * @return Une Map contenant la mise à jour
     */
    /** Montant d'un répéteur posé : 13 € Kyntus, 14 € Tisseo. */
    public static double unitPrice(ParametrageGrille grille) {
        return grille == ParametrageGrille.TISSEO ? 14.0 : 13.0;
    }

    /** Compatibilité : grille Kyntus. */
    public Map<String, Object> processLogistiqueLogic(double logistiquePrice, String action, Integer currentRepeteurs) {
        return processLogistiqueLogic(ParametrageGrille.KYNTUS, logistiquePrice, action, currentRepeteurs);
    }

    public Map<String, Object> processLogistiqueLogic(ParametrageGrille grille, double logistiquePrice, String action, Integer currentRepeteurs) {

        Map<String, Object> updates = new HashMap<>();

        // 🚨 SECURITE ABSOLUE: On check l'Action d'abord !
        if (action == null || action.trim().isEmpty()) return updates;
        String actionClean = action.trim().toLowerCase();

        // Si c'est Valide -> On ne touche à rien
        // contains (comme INST / MES) : « A contester », « à contester »… sont bien traités
        if (actionClean.contains("valid")) return updates;
        // Si ce n'est pas Contester -> On ne touche à rien
        if (!actionClean.contains("contest")) return updates;

        // --- DEBUT DU REVERSE-ENGINEERING LOGISTIQUE ---

        // 1. Déduction du nombre de répéteurs basé sur le prix
        double unit = unitPrice(grille);
        int expectedRepeteurs = 0;
        if (Math.abs(logistiquePrice - unit) < 0.005) {
            expectedRepeteurs = 1;
        } else if (Math.abs(logistiquePrice - 2 * unit) < 0.005) {
            expectedRepeteurs = 2;
        } else if (logistiquePrice > 2 * unit) {
            // ex : 39 (Kyntus) ou 42 (Tisseo) = 3 répéteurs
            expectedRepeteurs = (int) Math.floor(logistiquePrice / unit + 1e-9);
        }

        // 2. Récupération de la valeur actuelle (0 si null)
        int actualCurrent = (currentRepeteurs != null) ? currentRepeteurs : 0;

        // 🔥 THE PROFIT RULE: On prend toujours le MAX entre ce que dit le prix et ce qu'a dit le technicien ! 🔥
        int finalRepeteurs = Math.max(expectedRepeteurs, actualCurrent);

        // 3. Application de la mise à jour
        updates.put("nombreRepeteursPoses", finalRepeteurs);

        return updates;
    }
}