"""Données 100 % inventées : base (SQL), fichiers Excel et source d'interventions. python3 seed.py DOSSIER"""
import random, json, sys, os, datetime as D
OUT = sys.argv[1]; os.makedirs(OUT, exist_ok=True); R = random.Random(71)
PILOTS = ['Inès', 'Karim', 'Léa', 'Hugo', 'Samir', 'Clara', 'Théo', 'Yara']
VILLES = ['Valbourg', 'Montrive', 'Rivesol', 'Clairval', 'Hautelande', 'Brumelle', 'Port-Lys', 'Ormeval']
TPL = [('Raccordement décembre', 'Contrôle des raccordements du mois', 3, 96), ('SAV fibre', 'Reprises et dépannages', 2, 84), ('Audit photos', 'Lecture des photos de chantier', 2, 72), ('Reprise malfaçons', 'Dossiers à reprendre', 4, 64), ('Contrôle de pose', 'Conformité des poses', 2, 60), ('Zones denses', 'Immeubles et parties communes', 5, 52), ('Clôtures novembre', 'Dossiers du mois passé', 1, 40)]
FIELDS = ['ANALYSE', 'DÉCISION']
ANA = ['Contestable - Câble aérien sur poteau + groupe logement', 'Contestable - Façade, passage du câble visible', 'Contestable - Chambre, point de branchement confirmé', 'Validé - Photo conforme', 'Validé - Ajout du câble confirmé', 'Contestable - Aucun câble avant, un après travaux']
TYP = ['Aérien', 'Façade', 'Chambre', 'Immeuble']; ANO = ['Photo manquante', 'Réf. illisible', 'Étiquette absente', 'Câble non fixé', 'RAS']
q = lambda s: 'NULL' if s is None else "'" + str(s).replace("'", "''") + "'"
J = lambda o: q(json.dumps(o, ensure_ascii=False)) + '::jsonb'
S = ['begin;']
perms = {k: True for k in 'analyse tableau facture contestation api terrain tissue ventilation partenaires parametrage'.split()}
S.append("insert into users(id,username,password,role,active,error_count,manual_points,permissions) values (1,'Nora','demo','ADMIN',true,0,0,'{}');")
for i, p in enumerate(PILOTS):
    pr = dict(perms)
    if i == 3: pr = {k: k in ('analyse', 'tableau', 'terrain') for k in perms}
    S.append(f"insert into users(id,username,password,role,active,error_count,manual_points,permissions) values ({i+2},{q(p)},'demo','PILOT',{'false' if i == 7 else 'true'},{[0,2,1,3,0,1,4,2][i]},{[120,40,80,0,60,20,0,10][i]},{J(pr)});")
fid = 1
for i, (n, d, c, _) in enumerate(TPL):
    S.append(f"insert into workflow_template(id,name,description,complexity) values ({i+1},{q(n)},{q(d)},{c});")
    for f in FIELDS: S.append(f"insert into field_definitions(id,name,type,required,template_id) values ({fid},{q(f)},'TEXT',false,{i+1});"); fid += 1
S.append("insert into batches(id,file_name,imported_at,total_records) values (1,'Interventions_decembre.xlsx','2026-12-21 08:40:00',468);")
num, EPS, tid = 204800, [], 1
MIX = [(.22, .10, .22, .42, .04), (.30, .12, .20, .34, .04), (.18, .08, .26, .44, .04), (.34, .10, .16, .36, .04), (.24, .08, .24, .40, .04), (.40, .12, .14, .30, .04), (0, 0, .2, .8, 0)]
def eps():
    global num; num += R.choice([3, 5, 7, 11, 13]); return f'EPS-{num}'
def dyn(e, done):
    if e == 'EPS-204817': return {'Ville': 'Valbourg', 'Type': 'Aérien', 'Montant': '231,00 €', 'Secteur': 'S04', 'Technicien': 'TECH-042', 'Date pose': '18/12/2026', 'Nacelle': 'Oui', 'Anomalie 1': 'Photo manquante', 'Anomalie 2': 'RAS', 'Intervention': e, 'Groupe de catégorie Racco Logement': 'Aérien', 'Typologie PBO-PTO déclarée par le technicien': 'Aérien', 'ANALYSE': '', 'DÉCISION': ''}
    t = R.choice(TYP); a = R.choice(ANA)
    d = {'Ville': R.choice(VILLES), 'Type': t, 'Montant': f'{R.randint(60, 420)},00 €', 'Secteur': f'S{R.randint(1, 9):02d}', 'Technicien': f'TECH-{R.randint(11, 98):03d}', 'Date pose': f'{R.randint(1, 20):02d}/12/2026',
         'Nacelle': R.choice(['Oui', 'Non', 'Non']), 'Anomalie 1': R.choice(ANO), 'Anomalie 2': R.choice(ANO), 'Intervention': e, 'Groupe de catégorie Racco Logement': t, 'Typologie PBO-PTO déclarée par le technicien': R.choice(TYP),
         'ANALYSE': a if done else '', 'DÉCISION': (a.split(' - ')[0] if done else '')}
    return d
for i, (_, _, _, n) in enumerate(TPL):
    un = [26, 18, 22, 14, 0, 16, 0][i]
    for k in range(n + un):
        e = eps(); EPS.append(e); free = k >= n
        # Inès garde un tableau bien rempli sur la première mission
        pil = None if free else (2 if (i == 0 and k < 34) else 2 + (k * 5 + i) % 7)
        w = MIX[i] if not (i == 0 and k < 34) else (.36, .12, .26, .22, .04)
        st = 'A_FAIRE' if free else R.choices(['A_FAIRE', 'EN_COURS', 'DONE', 'VALIDE', 'REJETE'], w)[0]
        sec = 0 if st == 'A_FAIRE' else R.randint(140, 1500); ls = f"'2026-12-22 {R.randint(8, 9):02d}:{R.randint(1, 9):02d}:00'" if st == 'EN_COURS' else 'NULL'
        dl = '2026-12-%02d 18:00:00' % R.randint(28, 31)
        S.append(f"insert into tasks(id,eps_reference,status,batch_id,assigned_to,template_id,dynamic_data,deadline,imported_at,flagged_error,cumulative_time_seconds,last_started_at) values ({tid},{q(e)},'{st}',1,{pil or 'NULL'},{i+1},{J(dyn(e, st in ('DONE','VALIDE','REJETE')))},'{dl}','2026-12-{R.randint(14,21)} 08:{R.randint(10,59)}:00',false,{sec},{ls});"); tid += 1
# ---- Terrain et second client : versions successives d'un même dossier
HERO = 'EPS-204817'  # le dossier que le film suit d'un bout à l'autre
ETA = ['EN ATTENTE VALIDATION', 'EN COURS ANALYSE', 'RÉALISÉ OK', 'KO ANOMALIE']; COM = ['Photo jointe, conforme', 'Reprise planifiée', 'Étiquette posée', 'Client absent, nouveau rendez-vous', 'Câble refixé', 'Contrôle terminé', 'Pièce manquante', 'En attente du retour terrain']
def records(tab, base, pre, n, cat='RACC'):
    rows, rid = [], 1
    for k in range(n):
        e = HERO if (k == n - 1 and pre == 'EPS') else f'{pre}-{base + k * 7}'; nv = 4 if e == HERO else R.choices([1, 2, 3, 4], [.4, .3, .2, .1])[0]
        for v in range(1, nv + 1):
            etat = ETA[0] if (v < nv or R.random() < .3) else R.choice(ETA[1:]); com = COM[(k + v) % len(COM)] if not (k % 23 == 0) else COM[0]
            com = ['Câble aérien posé', 'Photo manquante, à renvoyer', 'Photo reçue', 'Contrôle terminé, conforme'][v - 1] if e == HERO else com
            d = {'etat': etat, 'commentaire': com, 'Ville': R.choice(VILLES), 'Technicien': f'TECH-{R.randint(11, 98):03d}', 'Type': R.choice(TYP), 'Montant': f'{R.randint(60, 420)},00 €', 'Secteur': f'S{R.randint(1, 9):02d}'}
            if e == HERO: d.update({'etat': 'RÉALISÉ OK' if v == 4 else ETA[1] if v == 2 else ETA[0], 'Ville': 'Valbourg', 'Technicien': 'TECH-042', 'Type': 'Aérien', 'Montant': '231,00 €', 'Secteur': 'S04'})
            rows.append((v, k, e, d))
    rows.sort(key=lambda r: (r[0], r[1]))
    for v, k, e, d in rows:
        S.append(f"insert into {tab}(id,eps_reference,dynamic_data,version,imported_at,import_year,import_month,category,source_file,file_rank,data_hash,pilot_id) values ({rid},{q(e)},{J(d)},'V{v}','2026-12-{17 + v if e == HERO else min(21, 5 + v * 4):02d} 0{R.randint(7, 9)}:{R.randint(10, 59)}:00',2026,12,'{cat}','Terrain_semaine_{48 + v}.xlsx',{v},{R.randint(1, 2**30)},2);"); rid += 1
    return rid
records('pilot_records', 310000, 'EPS', 2600); records('tissue_records', 88000, 'LOR', 1900)
for dom, f0 in (('KYNTUS', 'Terrain'), ('ORVANE', 'Terrain'), ('TISSUE', 'Lumea'), ('LUMEA', 'Lumea')):
    for v in range(1, 5): S.append(f"insert into record_import_logs(domain,category,import_year,import_month,filename,status,total_rows,inserted_rows,duplicate_rows,imported_at) values ('{dom}','RACC',2026,12,'{f0}_semaine_{48+v}.xlsx','SUCCESS',{900+v*211},{880+v*207},{20+v*4},'2026-12-{5+v*4:02d} 08:30:00');")
for t in 'users workflow_template field_definitions batches tasks pilot_records tissue_records record_import_logs'.split(): S.append(f"select setval(pg_get_serial_sequence('{t}','id'),(select max(id) from {t}));")
S.append('commit;'); open(OUT + '/seed.sql', 'w').write('\n'.join(S)); json.dump(EPS, open(OUT + '/eps.json', 'w'))
# ---- source d'interventions (remplace l'API du partenaire, en local)
ET = ['EN_ATTENTE_VALIDATION_PARTENAIRE', 'EN_ATTENTE_VALIDATION_TELVO', 'EN_ATTENTE_ANALYSE_PHOTOS', 'VALIDEE']; TI = {'QualificationRaccordement': ['RACCORDEMENT', 'BRASSAGE_PM', 'PLP'], 'QualificationSAV': ['SAV_STD', 'SAV_MC', 'SAV_REPRISE'], 'QualificationReseau': ['AUDITS', 'DESATURATION', 'REMISE_EN_ETAT']}
def dash(per, n, base):
    o = []
    for k in range(n):
        e = HERO if k == 0 and base == 512000 else f'EPS-{base + k * 9}'; nv = 4 if e == HERO else R.choices([1, 2, 3, 4, 5], [.35, .3, .2, .1, .05])[0]; ty = R.choices(list(TI), [.6, .25, .15])[0]; qs = []; dd = D.datetime(int(per[:4]), int(per[-2:]), R.randint(1, 18), R.randint(8, 17), R.randint(0, 59))
        if e == HERO: ty, dd = 'QualificationRaccordement', D.datetime(2026, 12, 18, 10, 20)
        for v in range(nv):
            last = v == nv - 1; et = (ET[0] if e == HERO else R.choices(ET, [.45, .2, .1, .25])[0]) if last else R.choice(ET[:3]); inst = R.randint(60, 320); el = {'INSTALLATION': inst, 'MES': R.choice([0, 18, 24, 32]), 'MATERIEL': R.choice([0, 6, 14, 30]), 'LOGISTIQUE': R.choice([0, 0, 15])}
            if e == HERO: el = {'INSTALLATION': 191, 'MES': 21, 'MATERIEL': 14, 'LOGISTIQUE': 15}
            qs.insert(0, {'identifiant': f'{R.getrandbits(32):08x}-{R.getrandbits(16):04x}-4{R.getrandbits(12):03x}-a{R.getrandbits(12):03x}-{R.getrandbits(48):012x}', 'date': (dd + D.timedelta(days=v, hours=R.randint(0, 7))).strftime('%Y-%m-%dT%H:%M:%S.000Z'), 'etat': et, '_type': ty, 'typeIntervention': 'RACCORDEMENT' if e == HERO else R.choice(TI[ty]), 'typeRaccordement': 'AERIEN' if e == HERO else R.choice(['AERIEN', 'FACADE', 'CHAMBRE', 'INTERIEUR', 'EXISTANTE']), 'typePrestation': 'STANDARD',
                'coutIntervention': {'montant': sum(el.values())}, 'elementsFacturationCalcule': [{'designationElementFacturation': a, 'montant': b} for a, b in el.items()],
                'etapeTraitementFacturation': {'_type': 'EtapeQualification', 'avis': 'FAVORABLE' if et == 'VALIDEE' else 'A_REVOIR', 'commentaire': R.choice(COM), 'acteur': {'login': R.choice(['a.morvan', 'j.delcourt', 's.vidal', 'm.renoir'])}}})
        o.append({'id': k + 1, 'idIntervention': e, 'periode': per, 'environment': 'DEMO', 'detail_intervention': json.dumps({'periode': per, 'codeCloture': 'OK', 'departement': str(R.randint(1, 89)), 'dateIntervention': dd.isoformat(), 'identifiantTechnicien': f'TECH-{R.randint(11,98):03d}', 'sousTraitant': 'Équipe ' + R.choice('ABCD'), 'oi': 'OI-1', 'qualificationInterventions': qs})})
    return o
json.dump({'2026_M12': dash('2026_M12', 2400, 512000), '2026_M11': dash('2026_M11', 600, 470000)}, open(OUT + '/dash.json', 'w'))
# ---- fichiers Excel
import openpyxl
def xl(name, head, rows, sheet='Feuil1'):
    wb = openpyxl.Workbook(); ws = wb.active; ws.title = sheet; ws.append(head)
    for r in rows: ws.append(r)
    wb.save(f'{OUT}/{name}')
N = 1240; ids = [HERO] + [f'EPS-{620000 + k * 13}' for k in range(1, N)]
xl('A_VIDE_decembre.xlsx', ['CODE_INTER', 'ETAT', 'VILLE', 'LIBELLE', 'PTO_INSTALLED', 'CATEG_RACC_LOGMNT_REAL', 'CATEG_RACC_LOGMNT_REAL_TIC', 'CODE_INSEE', 'INSTALLATION', 'MES', 'MATERIEL', 'SUPPORT', 'LOGISTIQUE', 'DEPLACEMENT', 'COEFF_ZONE', 'CODE_POSTAL', 'PRIX_HT_GOULOTTE', 'PRIX_HT_ETH', 'INTERNET_STATUS', 'PHONE_STATUS', 'TV_STATUS', 'TOTAL'],
   [[i, 'TERMINEE_OK', 'Valbourg' if i == HERO else R.choice(VILLES), R.choice(['Fibre Essentiel', 'Fibre Plus', 'Fibre Pro']), 'O', *(['Aérien'] * 2 if i == HERO else [R.choice(['Aérien', 'Façade', 'Chambre', 'Immeuble']), R.choice(['Aérien', 'Façade', 'Chambre', 'Immeuble'])]), f'{R.randint(10000, 12999)}', 0, 0, 0, 0, 0, 0, 1, '', 0, 0, 'OK', R.choice(['OK', 'NOK']), R.choice(['OK', 'NOK']), 0] for i in ids])
xl('TVC_decembre.xlsx', ['EPS', 'DURÉE', 'ANALYSE', 'METRAGE BY MAPS'], [[i, f'{R.randint(1, 5)}:{R.randint(10, 59)}', 'conforme' if R.random() < .8 else 'à revoir', R.randint(20, 240)] for i in ids[::4]])
xl('REPETEUR_decembre.xlsx', ['INTERVENTION', 'IMEIS RÉPÉTEURS'], [[i, ','.join(f'REP{R.randint(10**6, 10**7)}' for _ in range(R.randint(1, 2)))] for i in ids[::3]])
xl('DIAG_WIFI_decembre.xlsx', ['INTERVENTION', 'DIAGNOSTIC WIFI RÉALISÉ'], [[i, R.choice(['OUI', 'OUI', 'NON'])] for i in ids[::2]])
xl('QUESTIONS_decembre.xlsx', ['INTERVENTION', 'QUESTION NAME', 'RÉPONSE'], [[i, R.choice(['Message_Mise_en_service', 'Q_Client_Recuperation_Equipement', 'Q_TV']), R.choice(['OUI', 'n/a'])] for i in ids])
xl('INTERVENTION_decembre.xlsx', ['INTERVENTION', 'LIBELLE OFFRE'], [[i, R.choice(['Fibre Essentiel', 'Fibre Plus', 'Fibre Pro'])] for i in ids])
C = 860; cid = [HERO] + [f'EPS-{730000 + k * 17}' for k in range(1, C)]; g, f, ca, vf = [], [], [], []
for i in cid:
    a = [R.choice([94, 185, 231, 256]), R.choice([6, 14, 30]), R.choice([21, 24, 33]), R.choice([0, 0, 20]), R.choice([0, 15]), 0]; bad = R.random() < .34 or i == HERO; a = [231, 14, 21, 0, 15, 0] if i == HERO else a; b = list(a)
    nok = R.choice(['NOK_PHOTO', 'NOK_ETIQUETTE', 'NOK_FIXATION']) if bad and (i == HERO or R.random() < .75) else 'OK'
    if bad: a[0] = max(60, a[0] - R.choice([40, 90, 135]))
    if i == HERO: a[0], nok = 191, 'NOK_FIXATION'
    for p in [2] if i == HERO else range(R.choices([1, 2, 3], [.7, .22, .08])[0]): g.append([i, 'EN_ATTENTE_VALIDATION_PARTENAIRE', 'RACCORDEMENT' if i == HERO else R.choice(['RACCORDEMENT', 'BRASSAGE_PM', 'PLP']), R.choice(['Pose à justifier', 'Photo floue', 'Étiquette illisible']) if bad and nok == 'OK' and R.random() < .6 else '', 'OK', nok if R.random() < .5 else 'OK', nok, 'OK', 'OK', f'2026-M{10 + p}', a[0], a[1], a[2], a[3], a[4], a[5], sum(a)])
    f.append([i, b[0], b[2], b[1], b[3], b[4], b[5], sum(b), sum(a) - sum(b)])
    if i == HERO: ca.append([i, 'P2', 'Aérien', 'Aérien', 'Honoré'])
    elif R.random() < .7: ca.append([i, R.choice(['P1', 'P2', 'P3']), R.choice(['Aérien', 'Façade', 'Chambre']), R.choice(['Aérien', 'Façade', 'Chambre']), R.choice(['Honoré', 'Honoré', 'Reporté'])])
    vf.append([i, 'OK' if R.random() < .9 else 'NOK'])
xl('Global_decembre.xlsx', ['idIntervention', 'etat', 'typeIntervention', 'Commentaire Telvo', 'A3_FIN_CMD', 'KX', 'C1_NOK_POSE', 'C1_PHOTO', 'sousCategorieControlePhoto', 'periode', 'INSTALLATION', 'MATERIEL', 'MES', 'SUPPORT', 'LOGISTIQUE', 'GOULOTTE', 'TOTAL'], g)
xl('Facture_decembre.xlsx', ['idIntervention', 'INST', 'MES', 'MATERIEL', 'SUPPORT', 'LOGISTIQUE', 'GOULOTTE', 'TOTAL', 'Diff'], f)
xl('Controle_CA.xlsx', ['idIntervention', "Type d'installation validé par la CA", 'Typologie PBO-PTO validée par la CA', 'Typologie PBO-PTO déclarée par le technicien', 'Statut du RDV'], ca)
xl('Etat_VF.xlsx', ['EPS', 'ETAT VF (OK ou NOK)'], vf)
xl('Parametrage_decembre.xlsx', ['idIntervention', 'Action', 'INST', 'Type installation', 'typeIntervention', 'typeRaccordement ', 'estZoneComplexe', 'estPreAppel', 'MES', 'estMiseEnService', 'estBranchement', 'estDiagnosticWifi', 'estDiagnosticInternet', 'estDiagnosticTelephone', 'estDiagnosticTv', 'LOGISTIQUE', 'nombreRepeteursPoses'],
   [[i, 'Contester' if R.random() < .7 else 'Valider', R.choice([256, 258, 293.71, 231, 185, 188, 94, 97, 76, 60, 63]), R.choice(['O', 'E1', 'E2']), '', '', 'false', 'false', R.choice([9, 13, 21, 22, 24, 29, 30, 33]), 'false', 'false', 'false', 'false', 'false', 'false', R.choice([0, 15, 30]), 0] for i in cid])
PART = ['Alizé Réseaux', 'Boréal Fibre', 'Cassini Télécom', 'Delta Pose', 'Escale Réseau', 'Fjord Liaisons', 'Granit Travaux', 'Horizon Câblage', 'Isère Nova', 'Jade Connect', 'Kappa Terrain', 'Lagune Réseaux', 'Mistral Pose', 'Nacre Télécom', 'Onyx Fibre', 'Prisme Travaux']
vent = [[i, R.choices(PART, [16 - k * .8 for k in range(16)])[0], 'Valbourg' if i == HERO else R.choice(VILLES), 'Aérien' if i == HERO else R.choice(TYP), f'2026-12-{R.randint(1, 20):02d}', round(R.uniform(38, 260), 2)] for i in ids]
wb = openpyxl.Workbook(); H = ['CODE_INTER', 'PARTENAIRE', 'VILLE', 'TYPE', 'DATE', 'Mt SST']
for n, k in (('TCE', 0), ('PPE', 1), ('Contrôle Qualité', 2)):
    ws = wb.active if k == 0 else wb.create_sheet(); ws.title = n; ws.append(H)
    for r in vent[k::3]: ws.append([r[0], r[1], r[2], r[3], r[4], f'{r[5]:.2f} €'])
wb.save(OUT + '/Ventilation_decembre.xlsx'); json.dump([H] + vent, open(OUT + '/partenaires.json', 'w'))
xl('Injection_janvier.xlsx', ['Intervention', 'Ville', 'Type', 'Secteur', 'Technicien', 'Montant'], [[HERO, 'Valbourg', 'Aérien', 'S04', 'TECH-042', '231,00 €'] if k == 0 else [f'EPS-{905000 + k * 3}', R.choice(VILLES), R.choice(TYP), f'S{R.randint(1, 9):02d}', f'TECH-{R.randint(11, 98):03d}', f'{R.randint(60, 420)},00 €'] for k in range(320)])
print('données prêtes', tid - 1, 'tâches')
