package com.kyntus.Workflow.service;

import org.springframework.stereotype.Service;

import java.util.Map;
import java.util.HashMap;
import java.util.NavigableMap;
import java.util.TreeMap;

/**
 * INST : à partir du montant d'installation, retrouve typeIntervention / typeRaccordement /
 * estZoneComplexe / estPreAppel (uniquement si ACTION = Contester).
 *
 * KYNTUS : 4 montants par type (base, +3 pré-appel, ×1,15 zone complexe, les deux).
 * TISSEO : 1 seul montant par type (cellule fusionnée dans la grille) → les drapeaux
 *          zone complexe / pré-appel ne sont pas déduits (on garde ceux du fichier).
 *          DEPORT E3 n'existe pas chez Tisseo (« - » dans la grille).
 */
@Service
public class InstParametrageService {

    record InstRule(String typeIntervention, String typeRaccordement, boolean estZoneComplexe, boolean estPreAppel) {
    }

    private static final String RR = "RACCORDEMENT REPARATION";
    private static final double TOLERANCE = 0.1;
    /** Montant Kyntus du brassage PM (pas de montant Tisseo dans la grille). */
    private static final double KYNTUS_BRASSAGE_PM = 48.0;

    private static final NavigableMap<Double, InstRule> KYNTUS = new TreeMap<>();
    private static final NavigableMap<Double, InstRule> TISSEO = new TreeMap<>();

    static {
        // --- KYNTUS : base / pré-appel / zone complexe / les deux ---
        kyntus(303.0, 306.0, 348.45, 351.9, RR, "AERIEN");
        kyntus(273.0, 276.0, 313.95, 317.4, RR, "FACADE");
        kyntus(218.0, 221.0, 250.7, 254.15, RR, "CHAMBRE");
        kyntus(108.0, 111.0, 124.2, 127.65, RR, "INTERIEUR");
        kyntus(86.0, 89.0, 98.9, 102.35, "DEPORT", "DEPORT");
        kyntus(67.0, 70.0, 77.05, 80.5, "PLP", "EXISTANTE");

        // --- TISSEO (colonne « MT TISSEO ») ---
        TISSEO.put(545.65, new InstRule(RR, "AERIEN", false, false));
        TISSEO.put(477.61, new InstRule(RR, "FACADE", false, false));
        TISSEO.put(328.22, new InstRule(RR, "CHAMBRE", false, false));
        TISSEO.put(187.61, new InstRule(RR, "INTERIEUR", false, false));
        TISSEO.put(93.25, new InstRule("PLP", "EXISTANTE", false, false));
    }

    private static void kyntus(double base, double preAppel, double complexe, double lesDeux, String typeInter, String typeRacc) {
        KYNTUS.put(base, new InstRule(typeInter, typeRacc, false, false));
        KYNTUS.put(preAppel, new InstRule(typeInter, typeRacc, false, true));
        KYNTUS.put(complexe, new InstRule(typeInter, typeRacc, true, false));
        KYNTUS.put(lesDeux, new InstRule(typeInter, typeRacc, true, true));
    }

    /** Montant le plus proche dans la grille, à ± TOLERANCE près (recherche en O(log n)). */
    static InstRule find(ParametrageGrille grille, double price) {
        NavigableMap<Double, InstRule> dict = grille == ParametrageGrille.TISSEO ? TISSEO : KYNTUS;
        Map.Entry<Double, InstRule> lo = dict.floorEntry(price), hi = dict.ceilingEntry(price);
        Map.Entry<Double, InstRule> best = lo == null ? hi : hi == null ? lo
                : (price - lo.getKey() <= hi.getKey() - price ? lo : hi);
        return best != null && Math.abs(best.getKey() - price) <= TOLERANCE ? best.getValue() : null;
    }

    /** Le montant est-il connu de la grille (règle spéciale brassage comprise) ? */
    public boolean knowsPrice(ParametrageGrille grille, double price) {
        if (grille == ParametrageGrille.KYNTUS && Math.abs(price - KYNTUS_BRASSAGE_PM) <= 0.05) return true;
        return find(grille, price) != null;
    }

    /** Compatibilité : grille Kyntus. */
    public Map<String, Object> processInstLogic(
            double instPrice, String typeInstallation, String action,
            Boolean currentZoneComplexe, Boolean currentPreAppel) {
        return processInstLogic(ParametrageGrille.KYNTUS, instPrice, typeInstallation, action, currentZoneComplexe, currentPreAppel);
    }

    public Map<String, Object> processInstLogic(
            ParametrageGrille grille, double instPrice, String typeInstallation, String action,
            Boolean currentZoneComplexe, Boolean currentPreAppel) {

        Map<String, Object> updates = new HashMap<>();

        if (action == null || action.trim().isEmpty()) return updates;
        String actionClean = action.trim().toLowerCase();

        // contains (et pas startsWith) pour couvrir « à contester », espaces, etc.
        if (actionClean.contains("valid")) return updates;
        if (!actionClean.contains("contest")) return updates;

        // 🔥 REGLE BRASSAGE_PM (montant Kyntus) 🔥
        if (grille == ParametrageGrille.KYNTUS && Math.abs(instPrice - KYNTUS_BRASSAGE_PM) <= 0.05) {
            updates.put("typeIntervention", "BRASSAGE_PM");
            return updates;
        }

        InstRule rule = find(grille, instPrice);
        if (rule == null) return updates;

        updates.put("typeRaccordement", rule.typeRaccordement());

        // Logique additive : un drapeau déjà vrai dans le fichier reste vrai
        updates.put("estZoneComplexe", Boolean.TRUE.equals(currentZoneComplexe) || rule.estZoneComplexe());
        updates.put("estPreAppel", Boolean.TRUE.equals(currentPreAppel) || rule.estPreAppel());

        // TYPE INTERVENTION selon le « Type installation » (cas exp. de la grille) :
        //   O : Construction de prise → RACCORDEMENT
        //   E2                         → REPARATION
        //   E1                         → BRASSAGE_PM (typeIntervention ET typeRaccordement)
        if (RR.equals(rule.typeIntervention())) {
            String typeInstClean = typeInstallation != null ? typeInstallation.trim().toUpperCase() : "";
            if (typeInstClean.startsWith("E1")) {
                updates.put("typeIntervention", "BRASSAGE_PM");
                updates.put("typeRaccordement", "BRASSAGE_PM");
            } else if (typeInstClean.startsWith("E2")) {
                updates.put("typeIntervention", "REPARATION");
            } else {
                // « O » et toute autre valeur
                updates.put("typeIntervention", "RACCORDEMENT");
            }
        } else {
            updates.put("typeIntervention", rule.typeIntervention());
        }

        return updates;
    }
}
