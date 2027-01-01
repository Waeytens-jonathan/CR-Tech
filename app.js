
// ---------- Chargement à la demande des bibliothèques lourdes (PDF fusion, ZIP, cartes) ----------
const _LIBS = {
  pdflib: { css:[], js:['https://cdnjs.cloudflare.com/ajax/libs/pdf-lib/1.17.1/pdf-lib.min.js'], ok:() => !!window.PDFLib },
  zip:    { css:[], js:['https://cdnjs.cloudflare.com/ajax/libs/jszip/3.10.1/jszip.min.js'], ok:() => !!window.JSZip },
  carte:  { css:['https://unpkg.com/leaflet@1.9.4/dist/leaflet.css'],
            js:['https://unpkg.com/leaflet@1.9.4/dist/leaflet.js','https://unpkg.com/leaflet.heat@0.2.0/dist/leaflet-heat.js'],
            ok:() => !!(window.L && window.L.heatLayer) }
};
const _libsPromises = {};
function _chargerScript(src){
  return new Promise((resolve, reject) => {
    const el = document.createElement('script');
    el.src = src; el.onload = () => resolve(); el.onerror = () => reject(new Error('Chargement impossible : ' + src));
    document.head.appendChild(el);
  });
}
function _chargerCss(href){
  return new Promise(resolve => {
    const el = document.createElement('link');
    el.rel = 'stylesheet'; el.href = href; el.onload = () => resolve(); el.onerror = () => resolve();
    document.head.appendChild(el);
  });
}
function chargerLib(nom){
  const def = _LIBS[nom];
  if(!def) return Promise.reject(new Error('Bibliothèque inconnue : ' + nom));
  if(def.ok()) return Promise.resolve();
  if(!_libsPromises[nom]){
    _libsPromises[nom] = (async () => {
      await Promise.all(def.css.map(_chargerCss));
      for(const src of def.js){ await _chargerScript(src); }  // dans l'ordre (leaflet avant leaflet.heat)
      if(!def.ok()) throw new Error('Bibliothèque non disponible : ' + nom);
    })().catch(e => { delete _libsPromises[nom]; throw e; });
  }
  return _libsPromises[nom];
}

// ---------- Zoom photo global (clic = agrandir, reclic = réduire) ----------
// S'applique à toute photo affichée dans l'app : compte-rendu, plaque signalétique,
// dépôt, pose de pièce, reçu de remise... peu importe où elle apparaît.
(function initPhotoZoom(){
  const overlay = document.getElementById('photo-zoom-overlay');
  const zoomImg = document.getElementById('photo-zoom-img');
  if(!overlay || !zoomImg) return;

  const ZOOMABLE_SELECTOR = '.photo-thumb img, .detail-photos img, #plaque-thumb-img, .detail-sig img, .zoomable-photo';

  document.addEventListener('click', (e) => {
    const img = e.target.closest(ZOOMABLE_SELECTOR);
    if(img && img.src){
      zoomImg.src = img.src;
      overlay.style.display = 'flex';
    }
  });

  overlay.addEventListener('click', () => {
    overlay.style.display = 'none';
    zoomImg.src = '';
  });
})();

// ---------- Données ----------
const STORAGE_KEY = 'technikhome_reports';
const DRAFT_KEY = 'technikhome_draft';

// ---------- Supabase ----------
const SUPABASE_URL = 'https://gzrqkapwjwlwkvwtykfi.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_EKs2eR3Du9MYSnUgeTFtBQ_vnOOFqHt';
const sb = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// ---------- Authentification ----------
// --- Suggestions de marques d'appareils ---
const MARQUES_SUGGEREES = ['Bosch','Samsung','Whirlpool','LG','Siemens','Electrolux','Beko','Candy','Indesit','Miele','Brandt','De Dietrich','Thomson','Continental Edison','Haier','Hisense','Philips','Sony','Panasonic','Ariston','Hotpoint','Smeg','AEG','Bauknecht','Faure','Vedette','Sauter','Rosières','Scholtès','Zanussi','Fagor','Liebherr','Gorenje','Sharp','Toshiba','Daewoo','Dyson','Rowenta','Moulinex','Tefal','SEB','Karcher','Delonghi','Krups','Nespresso','Magimix'];

// Fonction générique de suggestion par préfixe — prend un élément directement (pas juste un id),
// pour pouvoir être appelée sur des champs créés dynamiquement (lignes d'appareils supplémentaires)
function attachTextSuggestions(input, options){
  if(!input || input._suggestAttached) return;
  input._suggestAttached = true;
  const dropdown = document.createElement('div');
  dropdown.className = 'text-suggest-dropdown';
  dropdown.style.cssText = 'position:fixed;z-index:10000;background:var(--card-bg,#162233);border:1px solid var(--border);border-radius:8px;max-height:180px;overflow-y:auto;display:none;box-shadow:0 4px 16px rgba(0,0,0,0.35);';
  document.body.appendChild(dropdown);

  function positionDropdown(){
    const rect = input.getBoundingClientRect();
    dropdown.style.left = rect.left + 'px';
    dropdown.style.top = (rect.bottom + 4) + 'px';
    dropdown.style.width = Math.max(rect.width, 160) + 'px';
  }

  function renderSuggestions(){
    const val = input.value.trim().toLowerCase();
    if(!val){ dropdown.style.display = 'none'; return; }
    const matches = options.filter(o => o.toLowerCase().startsWith(val) && o.toLowerCase() !== val);
    if(!matches.length){ dropdown.style.display = 'none'; return; }
    dropdown.innerHTML = matches.slice(0,8).map(o => `<div class="text-suggest-item" data-val="${escapeHtml(o)}" style="padding:0.5rem 0.7rem;cursor:pointer;font-size:0.88rem;color:var(--text);">${escapeHtml(o)}</div>`).join('');
    dropdown.querySelectorAll('.text-suggest-item').forEach(item => {
      item.addEventListener('mousedown', (e) => {
        e.preventDefault();
        input.value = item.dataset.val;
        dropdown.style.display = 'none';
        input.dispatchEvent(new Event('input', {bubbles:true}));
        input.dispatchEvent(new Event('change', {bubbles:true}));
      });
      item.addEventListener('mouseenter', () => { item.style.background = 'rgba(255,255,255,0.08)'; });
      item.addEventListener('mouseleave', () => { item.style.background = 'transparent'; });
    });
    positionDropdown();
    dropdown.style.display = 'block';
  }

  input.addEventListener('input', renderSuggestions);
  input.addEventListener('focus', renderSuggestions);
  input.addEventListener('blur', () => { setTimeout(() => { dropdown.style.display = 'none'; }, 150); });
  window.addEventListener('scroll', () => { if(dropdown.style.display === 'block') positionDropdown(); }, true);
}

function attachMarqueSuggestions(inputId){
  attachTextSuggestions(document.getElementById(inputId), MARQUES_SUGGEREES);
}

['f-marque','newrdv-marque'].forEach(attachMarqueSuggestions);
const EMAIL_DOMAINES_SUGGERES = ['gmail.com','hotmail.com','hotmail.fr','outlook.com','outlook.fr','yahoo.fr','yahoo.com','orange.fr','free.fr','laposte.net','wanadoo.fr','sfr.fr','icloud.com','live.fr'];

function attachEmailSuggestions(inputId){
  const input = document.getElementById(inputId);
  if(!input) return;
  const dropdown = document.createElement('div');
  dropdown.className = 'email-suggest-dropdown';
  dropdown.style.cssText = 'position:fixed;z-index:10000;background:var(--card-bg,#162233);border:1px solid var(--border);border-radius:8px;max-height:180px;overflow-y:auto;display:none;box-shadow:0 4px 16px rgba(0,0,0,0.35);';
  document.body.appendChild(dropdown);

  function positionDropdown(){
    const rect = input.getBoundingClientRect();
    dropdown.style.left = rect.left + 'px';
    dropdown.style.top = (rect.bottom + 4) + 'px';
    dropdown.style.width = Math.max(rect.width, 180) + 'px';
  }

  function renderSuggestions(){
    const val = input.value;
    const atIdx = val.indexOf('@');
    if(atIdx === -1 || !val.slice(0, atIdx)){ dropdown.style.display = 'none'; return; }
    const local = val.slice(0, atIdx);
    const domainePart = val.slice(atIdx+1).toLowerCase();
    const matches = EMAIL_DOMAINES_SUGGERES.filter(d => d.startsWith(domainePart));
    if(!matches.length || (matches.length === 1 && matches[0] === domainePart)){ dropdown.style.display = 'none'; return; }
    dropdown.innerHTML = matches.map(d => `<div class="email-suggest-item" data-domaine="${d}" style="padding:0.5rem 0.7rem;cursor:pointer;font-size:0.88rem;color:var(--text);">${escapeHtml(local)}@${d}</div>`).join('');
    dropdown.querySelectorAll('.email-suggest-item').forEach(item => {
      item.addEventListener('mousedown', (e) => {
        e.preventDefault();
        input.value = local + '@' + item.dataset.domaine;
        dropdown.style.display = 'none';
        input.dispatchEvent(new Event('input', {bubbles:true}));
        input.dispatchEvent(new Event('change', {bubbles:true}));
      });
      item.addEventListener('mouseenter', () => { item.style.background = 'rgba(255,255,255,0.08)'; });
      item.addEventListener('mouseleave', () => { item.style.background = 'transparent'; });
    });
    positionDropdown();
    dropdown.style.display = 'block';
  }

  input.addEventListener('input', renderSuggestions);
  input.addEventListener('focus', renderSuggestions);
  input.addEventListener('blur', () => { setTimeout(() => { dropdown.style.display = 'none'; }, 150); });
  window.addEventListener('scroll', () => { if(dropdown.style.display === 'block') positionDropdown(); }, true);
}

['f-email','cf-email','newrdv-email','nd-email','depot-edit-email'].forEach(attachEmailSuggestions);

async function initAuth(){
  const { data: { session } } = await sb.auth.getSession();
  if(session){
    onAuthenticated();
  } else {
    document.getElementById('login-overlay').style.display = 'flex';
  }
}

function onAuthenticated(){
  document.getElementById('login-overlay').style.display = 'none';
  if(typeof loadReportsFromSupabase === 'function') loadReportsFromSupabase();
  if(typeof loadFacturesLight === 'function') loadFacturesLight();
  if(typeof loadDevisLight === 'function') loadDevisLight();
  if(typeof checkDraft === 'function') checkDraft();
  setTimeout(() => { if(typeof synchroStatutsEnDevis === 'function') synchroStatutsEnDevis(); }, 6000);
  if(typeof renderJournee === 'function'){ showView('journee'); renderJournee(); }
  if(typeof verifierReponsesDevis === 'function'){
    verifierReponsesDevis();
    if(!window._pollReponsesDevis) window._pollReponsesDevis = setInterval(verifierReponsesDevis, 90000);
  }
}

document.getElementById('login-submit-btn').addEventListener('click', async () => {
  const email = document.getElementById('login-email').value.trim();
  const password = document.getElementById('login-password').value;
  const errEl = document.getElementById('login-error');
  errEl.textContent = '';
  if(!email || !password){
    errEl.textContent = 'Email et mot de passe requis';
    return;
  }
  const btn = document.getElementById('login-submit-btn');
  btn.disabled = true;
  btn.textContent = 'Connexion...';
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  btn.disabled = false;
  btn.textContent = 'Se connecter';
  if(error){
    errEl.textContent = 'Connexion impossible : ' + error.message;
    return;
  }
  onAuthenticated();
});

document.getElementById('login-password').addEventListener('keydown', (e) => {
  if(e.key === 'Enter') document.getElementById('login-submit-btn').click();
});

document.getElementById('logout-btn').addEventListener('click', async () => {
  if(!confirm('Se déconnecter ?')) return;
  await sb.auth.signOut();
  location.reload();
});

const TABLE = 'rapports';

// Convertit un objet "report" (format interne JS) -> ligne Supabase
// Calcule le montant réel (en €) déduit par la remise d'un dossier, à partir de son sous-total brut
// Un dossier est-il en situation d'impayé (> 15 jours, reste à encaisser > 0) ?
function joursDepuisIntervention(r){
  if(!r.date) return 0;
  return Math.floor((Date.now() - new Date(r.date + 'T00:00:00').getTime()) / 86400000);
}
function estEnRetardPaiement(r){
  if(r['exclu-impaye']) return false;
  if(r['dossier-assurance']) return false;
  if(!r.date) return false;
  if(r['paiement-statut'] === 'Gratuit') return false;
  const reste = parseFloat(r['reste-encaisser']) || 0;
  if(reste <= 0) return false;
  return joursDepuisIntervention(r) > 15;
}

async function envoyerRelanceImpaye(r){
  const reste = parseFloat(r['reste-encaisser']) || 0;
  const emailCible = await getEmailAJour(r);
  if(!emailCible){ showToast('Email du client manquant', true); return; }

  if(!confirm(`Confirmer l'envoi de la relance de paiement à ${r.prenom || ''} ${r.nom || ''} (${emailCible}) pour ${reste.toFixed(2)} € restant dû, avec un délai de 48h ?`)) return;

  const btn = document.getElementById('relance-impaye-btn');
  if(btn){ btn.disabled = true; btn.textContent = 'Envoi en cours…'; }

  try{
    // Récupérer la facture liée si elle existe, pour joindre son PDF et son numéro
    const factureLight = facturesLight.find(f => f.rapport_app_id === r.id);
    let numeroFacture = '', dateEmissionFacture = '', pdfBase64Facture = null;
    if(factureLight){
      const { data: factureRow, error: factureErr } = await sb.from('factures').select('numero,date_emission,pdf_base64').eq('app_id', factureLight.app_id).single();
      if(!factureErr && factureRow){
        numeroFacture = factureRow.numero || '';
        dateEmissionFacture = factureRow.date_emission || '';
        pdfBase64Facture = factureRow.pdf_base64 || null;
      }
    }

    if(!_agendaConfigCache){ try{ await getAgendaParams(); }catch(e){} }

    const { error } = await sb.functions.invoke('send-relance-impaye', {
      body: {
        email: emailCible,
        cc_email: 'technikhome62@gmail.com',
        nom: r.nom || '', prenom: r.prenom || '',
        appareil: r.appareil || '',
        date_prestation: r.date || '',
        numero_facture: numeroFacture,
        date_emission_facture: dateEmissionFacture,
        montant: reste.toFixed(2),
        rib_titulaire: (_agendaConfigCache && _agendaConfigCache.ribTitulaire) || '',
        rib_iban: (_agendaConfigCache && _agendaConfigCache.ribIban) || '',
        rib_bic: (_agendaConfigCache && _agendaConfigCache.ribBic) || '',
        pdf_base64: pdfBase64Facture
      }
    });
    if(error) throw error;
    showToast('Relance envoyée au client (en copie à toi-même)');
  }catch(e){
    console.error('Erreur envoi relance impayé :', e);
    showToast('Échec de l\'envoi : ' + (e.message || 'voir console'), true);
  }
  if(btn){ btn.disabled = false; btn.textContent = 'Envoyer la relance (48h pour régulariser)'; }
}

// ---------- Prestations complémentaires (ex : réparation de carte électronique) ----------
// Facturées en plus du forfait de main-d'œuvre, jamais comme une pièce. Chaque prestation : { libelle, prix, cout }
// (cout = coût des composants utilisés, interne : compté dans les stats, jamais affiché au client).
var prestationRows = [];
function prestationsDe(r){
  if(r && Array.isArray(r.prestations)) return r.prestations.filter(p => p && ((parseFloat(p.prix) || 0) > 0));
  return [];
}
function totalPrestations(r){ return prestationsDe(r).reduce((sum, p) => sum + (parseFloat(p.prix) || 0), 0); }
function coutPrestations(r){ return prestationsDe(r).reduce((sum, p) => sum + (parseFloat(p.cout) || 0), 0); }

// Montant réellement encaissé sur un dossier (remise et reste à encaisser déduits, remboursement soustrait)
function caEncaisseRapport(r){
  const mo = (parseFloat(r['cout-mo']) || 0) + totalPrestations(r);
  const pieces = parseFloat(r['cout-pieces']) || 0;
  const depl = parseFloat(r['cout-deplacement']) || 0;
  const montantLigne = mo + pieces + depl;
  const remiseMontant = calculerMontantRemise(r);
  const montantNetFacture = Math.max(0, montantLigne - remiseMontant);
  const reste = parseFloat(r['reste-encaisser']) || 0;
  const encaisseNet = Math.max(0, montantNetFacture - reste);
  const ratioEncaisse = montantLigne > 0 ? Math.max(0, Math.min(1, encaisseNet / montantLigne)) : 1;

  let moEncaisse = mo * ratioEncaisse;
  let piecesEncaisse = pieces * ratioEncaisse;
  let deplEncaisse = depl * ratioEncaisse;

  const remboursementMontant = parseFloat(r['remboursement-montant']) || 0;
  if(remboursementMontant > 0){
    if(r['remboursement-categorie'] === 'piece') piecesEncaisse = Math.max(0, piecesEncaisse - remboursementMontant);
    else if(r['remboursement-categorie'] === 'mo') moEncaisse = Math.max(0, moEncaisse - remboursementMontant);
    else if(r['remboursement-categorie'] === 'deplacement') deplEncaisse = Math.max(0, deplEncaisse - remboursementMontant);
  }

  return { moEncaisse, piecesEncaisse, deplEncaisse, total: moEncaisse + piecesEncaisse + deplEncaisse };
}

// Meilleure journée (CA encaissé le plus élevé) sur un ensemble de dossiers donné
function calculerMeilleureJournee(rapports){
  const caParJour = {};
  rapports.forEach(r => {
    if(!r.date) return;
    caParJour[r.date] = (caParJour[r.date] || 0) + caEncaisseRapport(r).total;
  });
  let meilleureDate = null, meilleurMontant = 0;
  Object.keys(caParJour).forEach(date => {
    if(caParJour[date] > meilleurMontant){
      meilleurMontant = caParJour[date];
      meilleureDate = date;
    }
  });
  return { date: meilleureDate, montant: meilleurMontant };
}

function calculerMontantRemise(r){
  const remiseValeur = parseFloat(r['remise-valeur']) || 0;
  if(remiseValeur <= 0) return 0;
  const sousTotal = (parseFloat(r['cout-mo'])||0) + totalPrestations(r) + (parseFloat(r['cout-pieces'])||0) + (parseFloat(r['cout-deplacement'])||0);
  const montant = r['remise-type'] === 'pct' ? sousTotal * (remiseValeur/100) : remiseValeur;
  return Math.min(sousTotal, montant);
}

function reportToRow(r){
  // Gère la date de clôture (déclenche le compte à rebours d'archivage automatique) de façon
  // centralisée, ici, pour que ça s'applique peu importe par quel écran le dossier a été
  // marqué Terminée/Non réparable — pas seulement depuis Suivi du dossier.
  const estPretPourArchive = ['Terminée','Non_reparable'].includes(r.statut) && !!r['facture-creee'];
  if(estPretPourArchive && !r.date_termine){
    r.date_termine = new Date().toISOString();
  } else if(!estPretPourArchive){
    r.date_termine = null;
  }

  // Repère la date du dernier encaissement réel (ex : encaissement du reste lors d'une pose de
  // pièce, bien après la date de l'intervention) — comparé au montant restant avant cette sauvegarde,
  // pour que les stats "Aujourd'hui" reflètent quand l'argent est vraiment rentré, pas la date du CR.
  const ancienReport = reports.find(rep => rep.id === r.id);
  const totalActuelPourEncaissement = (parseFloat(r['cout-mo'])||0) + totalPrestations(r) + (parseFloat(r['cout-pieces'])||0) + (parseFloat(r['cout-deplacement'])||0);
  const ancienReste = ancienReport ? (parseFloat(ancienReport['reste-encaisser']) || 0) : totalActuelPourEncaissement;
  const nouveauReste = parseFloat(r['reste-encaisser']) || 0;
  if(nouveauReste < ancienReste - 0.01){
    r.date_dernier_encaissement = todayISO();
  }

  const row = {
    app_id: r.id,
    ref: r.ref || '',
    date: r.date || '',
    heure: r.heure || '',
    technicien: r.technicien || '',
    nom: r.nom || '',
    prenom: r.prenom || '',
    adresse: r.adresse || '',
    cp: r.cp || '',
    ville: r.ville || '',
    tel: r.tel || '',
    tel_interlocuteur: r['tel-interlocuteur'] || null,
    type_client: r['type-client'] || 'particulier',
    entreprise_nom: r['type-client'] === 'professionnel' ? (r['entreprise-nom'] || null) : null,
    entreprise_siret: r['type-client'] === 'professionnel' ? (r['entreprise-siret'] || null) : null,
    remboursement_motif: r['remboursement-montant'] ? (r['remboursement-motif'] || '') : null,
    remboursement_montant: r['remboursement-montant'] || null,
    remboursement_categorie: r['remboursement-montant'] ? (r['remboursement-categorie'] || null) : null,
    remise_type: r['remise-valeur'] ? (r['remise-type'] || 'eur') : null,
    remise_valeur: r['remise-valeur'] || null,
    remise_montant: r['remise-valeur'] ? calculerMontantRemise(r) : null,
    email: r.email || '',
    appareil: r.appareil || '',
    marque: r.marque || '',
    modele: r.modele || '',
    serie: r.serie || '',
    age: r.age || '',
    panne: r.panne || '',
    diagnostic: r.diagnostic || '',
    travaux: r.travaux || '',
    evenement_exterieur: !!r['evenement-exterieur'],
    evenement_type: r['evenement-type'] || null,
    evenement_details: r['evenement-details'] || '',
    statue: r.statut || '',
    duree: r.duree || '',
    notes: r.notes || '',
    commande_piece: !!r['commande-piece'],
    piece_recue: !!r['piece-recue'],
    piece_suivi_statut: r['piece-suivi-statut'] || null,
    piece_posee: !!r['piece-posee'],
    piece_desc: r['piece-desc'] || '',
    piece_prix: r['piece-cout'] || '',
    prix_fournisseur: r['prix-fournisseur'] || '',
    cout_piece: r['cout-pieces'] || '',
    cout_main_oeuvre: r['cout-mo'] || '',
    cout_deplacement: r['cout-deplacement'] || '',
    cout_total: r['cout-total'] || '',
    paiement_statue: r['paiement-statut'] || '',
    reste_encaisser: r['reste-encaisser'] || '',
    mode_paiement: r['paiement-moyen'] || '',
    paiement_especes: r['paiement-especes'] || null,
    paiement_carte: r['paiement-carte'] || null,
    garantie: !!r.garantie,
    facture_creee: !!r['facture-creee'],
    exclu_impaye: !!r['exclu-impaye'],
    dossier_assurance: !!r['dossier-assurance'],
    documents_envoyes: !!r.documents_envoyes,
    conseil_entretien: !!r['conseils-entretien'],
    photos: JSON.stringify(r.photos || []),
    photos_plaque: JSON.stringify(r.plaquePhoto ? [r.plaquePhoto] : []),
    photos_pieces: JSON.stringify([]),
    signature: r.signature || '',
    stock_piece: (r.stockPieces && r.stockPieces.length) ? JSON.stringify(r.stockPieces) : '',
    photo_piece_posee: r.photoPiecePosee || '',
    piece_depose_nom: r.pieceDeposeNom || '',
    piece_depose_ref: r.pieceDeposeRef || '',
    piece_depose_photos: r.pieceDeposePhotos ? JSON.stringify(r.pieceDeposePhotos) : '',
    pieces_posees: (Array.isArray(r.piecesPosees) && r.piecesPosees.length) ? JSON.stringify(r.piecesPosees) : '',
    pieces_commandees: r['pieces-commandees-json'] || '',
    client_id: r.client_id || null,
    dossier_id: r.dossier_id || null,
    rdv_app_id: r.rdv_app_id || null,
    depot_app_id: r.depot_app_id || null,
    is_sav: !!r.is_sav,
    parent_app_id: r.parent_app_id || null,
    sav_raison: r.sav_raison || null,
    date_termine: r.date_termine || null,
    date_dernier_encaissement: r.date_dernier_encaissement || null,
    _is_draft: false
  };
  // Champs sans colonne dédiée -> regroupés dans "notes" pour ne rien perdre
  const extra = {};
  if(r['piece-delai']) extra.piece_delai = r['piece-delai'];
  if(r['livraison']) extra.livraison = r['livraison'];
  if(r['acompte-montant']) extra.acompte_montant = r['acompte-montant'];
  if(r['devis-a-faire']) extra.devis_a_faire = true;
  if(Array.isArray(r.prestations) && r.prestations.length) extra.prestations = r.prestations;
  if(Array.isArray(r.complements) && r.complements.length) extra.complements = r.complements;
  if(r._draftStep !== undefined) extra._draftStep = r._draftStep;
  if(r.sav_probleme) extra.sav_probleme = r.sav_probleme;
  if(r.sav_resolution) extra.sav_resolution = r.sav_resolution;
  if(r.sav_piece) extra.sav_piece = r.sav_piece;
  if(Object.keys(extra).length){
    row.notes = (row.notes ? row.notes + '\n' : '') + '[meta]' + JSON.stringify(extra);
  }
  return row;
}

// Convertit une ligne Supabase -> objet "report" (format interne JS)
function rowToReport(row){
  let notes = row.notes || '';
  let extra = {};
  const metaIdx = notes.indexOf('[meta]');
  if(metaIdx !== -1){
    try{ extra = JSON.parse(notes.slice(metaIdx + 6)); }catch(e){}
    notes = notes.slice(0, metaIdx);
  }
  const isLightRow = !('photos' in row);
  let photos = [], plaquePhotoArr = [];
  try{ photos = row.photos ? JSON.parse(row.photos) : []; }catch(e){ photos = []; }
  try{ plaquePhotoArr = row.photos_plaque ? JSON.parse(row.photos_plaque) : []; }catch(e){ plaquePhotoArr = []; }
  return {
    id: row.app_id,
    ref: row.ref,
    date: row.date,
    heure: row.heure,
    technicien: row.technicien,
    nom: row.nom,
    prenom: row.prenom,
    adresse: row.adresse,
    cp: row.cp,
    ville: row.ville,
    tel: row.tel,
    'tel-interlocuteur': row.tel_interlocuteur || '',
    'type-client': row.type_client || 'particulier',
    'entreprise-nom': row.entreprise_nom || '',
    'entreprise-siret': row.entreprise_siret || '',
    'remboursement-motif': row.remboursement_motif || '',
    'remboursement-montant': row.remboursement_montant || '',
    'remboursement-categorie': row.remboursement_categorie || '',
    'remise-type': row.remise_type || 'eur',
    'remise-valeur': row.remise_valeur || '',
    'remise-montant': row.remise_montant || '',
    email: row.email,
    appareil: row.appareil,
    marque: row.marque,
    modele: row.modele,
    serie: row.serie,
    age: row.age,
    panne: row.panne,
    diagnostic: row.diagnostic || '',
    travaux: row.travaux,
    'evenement-exterieur': !!row.evenement_exterieur,
    'evenement-type': row.evenement_type || '',
    'evenement-details': row.evenement_details || '',
    statut: row.statue,
    duree: row.duree,
    notes: notes,
    'commande-piece': !!row.commande_piece,
    'piece-recue': !!row.piece_recue,
    'piece-suivi-statut': row.piece_suivi_statut || '',
    'piece-posee': !!row.piece_posee,
    'piece-desc': row.piece_desc,
    'piece-cout': row.piece_prix,
    'prix-fournisseur': row.prix_fournisseur,
    'piece-delai': extra.piece_delai || '',
    'livraison': extra.livraison || 'standard',
    'cout-pieces': row.cout_piece,
    'cout-mo': row.cout_main_oeuvre,
    'cout-deplacement': row.cout_deplacement,
    'cout-total': row.cout_total,
    'paiement-statut': row.paiement_statue,
    'reste-encaisser': row.reste_encaisser,
    'acompte-montant': extra.acompte_montant || '',
    'devis-a-faire': !!extra.devis_a_faire,
    complements: Array.isArray(extra.complements) ? extra.complements : [],
    prestations: Array.isArray(extra.prestations) ? extra.prestations : [],
    documents_envoyes: row.documents_envoyes != null ? !!row.documents_envoyes : !!extra.documents_envoyes,
    sav_probleme: extra.sav_probleme || '',
    sav_resolution: extra.sav_resolution || '',
    sav_piece: extra.sav_piece || null,
    'paiement-moyen': row.mode_paiement,
    'paiement-especes': row.paiement_especes || '',
    'paiement-carte': row.paiement_carte || '',
    garantie: !!row.garantie,
    'facture-creee': !!row.facture_creee,
    'exclu-impaye': !!row.exclu_impaye,
    'dossier-assurance': !!row.dossier_assurance,
    'conseils-entretien': !!row.conseil_entretien,
    photos: photos,
    plaquePhoto: plaquePhotoArr[0] || null,
    signature: row.signature || null,
    stockPieces: row.stock_piece ? (() => {
      try{
        const parsed = JSON.parse(row.stock_piece);
        return Array.isArray(parsed) ? parsed : [parsed];
      }catch(e){ return []; }
    })() : [],
    photoPiecePosee: row.photo_piece_posee || null,
    pieceDeposeNom: row.piece_depose_nom || '',
    pieceDeposeRef: row.piece_depose_ref || '',
    pieceDeposePhotos: row.piece_depose_photos ? (() => { try{ return JSON.parse(row.piece_depose_photos); }catch(e){ return []; } })() : [],
    piecesPosees: row.pieces_posees ? (() => { try{ return JSON.parse(row.pieces_posees); }catch(e){ return []; } })() : [],
    piecesCommandees: row.pieces_commandees ? (() => { try{ return JSON.parse(row.pieces_commandees); }catch(e){ return []; } })() : [],
    client_id: row.client_id || null,
    dossier_id: row.dossier_id || null,
    rdv_app_id: row.rdv_app_id || null,
    depot_app_id: row.depot_app_id || null,
    date_termine: row.date_termine || null,
    date_dernier_encaissement: row.date_dernier_encaissement || null,
    date_archivage: row.date_archivage || null,
    is_sav: !!row.is_sav,
    parent_app_id: row.parent_app_id || null,
    sav_raison: row.sav_raison || null,
    created_at: row.created_at || null,
    _isDraft: !!row._is_draft,
    _draftStep: extra._draftStep,
    _lightOnly: isLightRow
  };
}

let reports = [];
let reportsLoaded = false;
let dossiers = [];
let currentDossier = null;
let currentDossierRapports = [];
let activeDossierTabIdx = 0;

// Colonnes légères : tout sauf les photos/signatures (chargées à la demande, voir ensureFullReportLoaded)
const LIGHT_REPORT_COLUMNS = 'app_id,ref,date,heure,technicien,nom,prenom,adresse,cp,ville,tel,tel_interlocuteur,email,type_client,entreprise_nom,entreprise_siret,remboursement_motif,remboursement_montant,remboursement_categorie,remise_type,remise_valeur,remise_montant,appareil,marque,modele,serie,age,panne,diagnostic,travaux,evenement_exterieur,evenement_type,evenement_details,statue,duree,notes,commande_piece,piece_recue,piece_suivi_statut,piece_posee,piece_desc,piece_prix,prix_fournisseur,cout_piece,cout_main_oeuvre,cout_deplacement,cout_total,paiement_statue,reste_encaisser,mode_paiement,paiement_especes,paiement_carte,garantie,facture_creee,exclu_impaye,dossier_assurance,documents_envoyes,conseil_entretien,stock_piece,piece_depose_nom,piece_depose_ref,pieces_posees,pieces_commandees,client_id,dossier_id,rdv_app_id,depot_app_id,date_termine,date_dernier_encaissement,date_archivage,is_sav,parent_app_id,sav_raison,created_at,_is_draft';

async function loadReportsFromSupabase(){
  try{
    const { data, error } = await sb
      .from(TABLE)
      .select(LIGHT_REPORT_COLUMNS)
      .order('created_at', { ascending: false });
    if(error) throw error;
    reports = (data || []).map(rowToReport);
  }catch(e){
    console.error('Erreur chargement Supabase :', e, JSON.stringify(e, Object.getOwnPropertyNames(e)));
    showToast('Connexion au cloud impossible : ' + (e.message || e.code || 'voir console'), true);
    reports = [];
  }
  reportsLoaded = true;
  if(typeof afterReportsLoaded === 'function') afterReportsLoaded();
}

// Complète un report "léger" avec ses photos/signature, uniquement à l'ouverture d'un dossier précis
async function ensureFullReportLoaded(r){
  if(!r || !r._lightOnly) return r;
  try{
    const { data, error } = await sb
      .from(TABLE)
      .select('photos,photos_plaque,signature,photo_piece_posee,piece_depose_photos')
      .eq('app_id', r.id)
      .single();
    if(error) throw error;
    try{ r.photos = data.photos ? JSON.parse(data.photos) : []; }catch(e){ r.photos = []; }
    try{ const arr = data.photos_plaque ? JSON.parse(data.photos_plaque) : []; r.plaquePhoto = arr[0] || null; }catch(e){ r.plaquePhoto = null; }
    r.signature = data.signature || null;
    r.photoPiecePosee = data.photo_piece_posee || null;
    try{ r.pieceDeposePhotos = data.piece_depose_photos ? JSON.parse(data.piece_depose_photos) : []; }catch(e){ r.pieceDeposePhotos = []; }
    delete r._lightOnly;
  }catch(e){
    console.error('Erreur chargement photos/signature :', e);
  }
  return r;
}

async function saveReportToSupabase(report){
  const row = reportToRow(report);
  try{
    const { error } = await sb.from(TABLE).upsert(row, { onConflict: 'app_id' });
    if(error) throw error;
  }catch(e){
    console.error('Erreur sauvegarde Supabase :', e, JSON.stringify(e, Object.getOwnPropertyNames(e)));
    showToast('Échec sync cloud : ' + (e.message || e.code || 'voir console'), true);
  }
}

async function deleteReportFromSupabase(id){
  try{
    const { error } = await sb.from(TABLE).delete().eq('app_id', id);
    if(error) throw error;
  }catch(e){
    console.error('Erreur suppression Supabase :', e, JSON.stringify(e, Object.getOwnPropertyNames(e)));
    showToast('Échec suppression cloud : ' + (e.message || e.code || 'voir console'), true);
  }
}

// ---------- Agenda (RDV pris depuis le site) ----------
const RDV_TABLE = 'rdv';
const MEMOS_TABLE = 'memos_depot';
let agendaMemos = [];
let agendaMemoExpanded = true;
let agendaMemoAdding = false;

async function loadMemosFromSupabase(){
  try{
    const { data, error } = await sb.from(MEMOS_TABLE).select('*').order('created_at', { ascending: true });
    if(error) throw error;
    return data || [];
  }catch(e){
    console.error('Erreur chargement mémos dépôt :', e);
    return [];
  }
}

function renderMemoWidget(iso){
  const el = document.getElementById('agenda-memo-widget');
  if(!el) return;
  const memosJour = agendaMemos.filter(m => m.date === iso);
  const nonFaits = memosJour.filter(m => !m.fait).length;

  let html = `<div style="background:rgba(245,166,35,0.06);border:1px solid rgba(245,166,35,0.3);border-radius:10px;padding:0.7rem 0.9rem;">
    <div style="display:flex;align-items:center;justify-content:space-between;cursor:pointer;" id="memo-widget-toggle">
      <div style="display:flex;align-items:center;gap:0.4rem;">
        <span style="font-weight:700;font-size:0.9rem;color:var(--orange);">Mémo dépôts</span>
        ${nonFaits ? `<span style="font-size:0.72rem;background:var(--orange);color:var(--navy);padding:0.1rem 0.5rem;border-radius:20px;font-weight:700;">${nonFaits}</span>` : ''}
      </div>
      <span style="font-size:0.85rem;color:var(--text-muted);">${agendaMemoExpanded ? '▲' : '▼'}</span>
    </div>`;

  if(agendaMemoExpanded){
    if(memosJour.length){
      html += '<div style="margin-top:0.6rem;display:flex;flex-direction:column;gap:0.4rem;">';
      memosJour.forEach(m => {
        html += `<div style="background:rgba(255,255,255,0.03);border:1px solid var(--border);border-radius:8px;padding:0.5rem 0.6rem;display:flex;align-items:center;gap:0.5rem;">
          <input type="checkbox" class="memo-fait-checkbox" data-memo-id="${escapeHtml(m.app_id)}" ${m.fait?'checked':''} style="flex:0 0 auto;width:16px;height:16px;margin:0;">
          <div style="flex:1 1 auto;min-width:0;text-align:left;${m.fait?'opacity:0.5;text-decoration:line-through;':''}">
            <div style="font-size:0.85rem;font-weight:600;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml([m.prenom,m.nom].filter(Boolean).join(' ')||'—')}${m.appareil ? ' <span style="font-weight:400;color:var(--text-muted);">— '+escapeHtml(m.appareil)+'</span>' : ''}</div>
            ${m.horaire ? `<div style="font-size:0.75rem;color:var(--orange);margin-top:0.1rem;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;">${escapeHtml(m.horaire)} heures</div>` : ''}
          </div>
          <span class="memo-delete-btn" data-memo-id="${escapeHtml(m.app_id)}" style="flex:0 0 auto;cursor:pointer;padding:0.2rem;display:flex;align-items:center;">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="#e0584f" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><polyline points="3 6 5 6 21 6"></polyline><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"></path><path d="M10 11v11"></path><path d="M14 11v11"></path><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"></path></svg>
          </span>
        </div>`;
      });
      html += '</div>';
    }

    if(agendaMemoAdding){
      html += `<div style="margin-top:0.6rem;display:flex;flex-direction:column;gap:0.4rem;">
        <input type="text" id="memo-add-nom" placeholder="Nom" style="width:100%;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.85rem;box-sizing:border-box;">
        <input type="text" id="memo-add-prenom" placeholder="Prénom" style="width:100%;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.85rem;box-sizing:border-box;">
        <input type="text" id="memo-add-appareil" placeholder="Appareil" style="width:100%;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.85rem;box-sizing:border-box;">
        <select id="memo-add-horaire" style="width:100%;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.85rem;box-sizing:border-box;">
          <option value="">Horaire non précisé</option>
          ${Array.from({length:15}, (_,i) => i+7).map(h => `<option value="${h}">${h}h</option>`).join('')}
        </select>
        <div style="display:flex;gap:0.4rem;">
          <button class="btn btn-outline" id="memo-add-cancel" style="flex:1;font-size:0.82rem;padding:0.4rem;">Annuler</button>
          <button class="btn btn-primary" id="memo-add-save" style="flex:1;font-size:0.82rem;padding:0.4rem;">Ajouter</button>
        </div>
      </div>`;
    } else {
      html += `<button class="btn btn-outline" id="memo-add-btn" style="width:100%;margin-top:0.6rem;font-size:0.82rem;padding:0.4rem;">+ Ajouter un mémo</button>`;
    }
  }

  html += '</div>';
  el.innerHTML = html;

  document.getElementById('memo-widget-toggle').addEventListener('click', () => {
    agendaMemoExpanded = !agendaMemoExpanded;
    renderMemoWidget(iso);
  });

  el.querySelectorAll('.memo-fait-checkbox').forEach(cb => {
    cb.addEventListener('change', async () => {
      const id = cb.dataset.memoId;
      const memo = agendaMemos.find(m => m.app_id === id);
      if(!memo) return;
      memo.fait = cb.checked;
      renderMemoWidget(iso);
      try{
        const { error } = await sb.from(MEMOS_TABLE).update({ fait: cb.checked }).eq('app_id', id);
        if(error) throw error;
      }catch(e){
        console.error('Erreur mise à jour mémo :', e);
        showToast('Erreur : mise à jour non enregistrée', true);
      }
    });
  });

  el.querySelectorAll('.memo-delete-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const id = btn.dataset.memoId;
      agendaMemos = agendaMemos.filter(m => m.app_id !== id);
      renderMemoWidget(iso);
      try{
        const { error } = await sb.from(MEMOS_TABLE).delete().eq('app_id', id);
        if(error) throw error;
      }catch(e){
        console.error('Erreur suppression mémo :', e);
        showToast('Erreur : suppression non enregistrée', true);
      }
    });
  });

  const addBtn = document.getElementById('memo-add-btn');
  if(addBtn) addBtn.addEventListener('click', () => {
    agendaMemoAdding = true;
    renderMemoWidget(iso);
    document.getElementById('memo-add-nom').focus();
  });

  const cancelBtn = document.getElementById('memo-add-cancel');
  if(cancelBtn) cancelBtn.addEventListener('click', () => {
    agendaMemoAdding = false;
    renderMemoWidget(iso);
  });

  const saveBtn = document.getElementById('memo-add-save');
  if(saveBtn) saveBtn.addEventListener('click', async () => {
    const nom = document.getElementById('memo-add-nom').value.trim();
    const prenom = document.getElementById('memo-add-prenom').value.trim();
    const appareil = document.getElementById('memo-add-appareil').value.trim();
    const horaire = document.getElementById('memo-add-horaire').value.trim();
    if(!nom && !prenom){ showToast('Merci de renseigner au moins un nom ou prénom', true); return; }
    const nouveauMemo = { app_id: 'memo_' + Date.now(), date: iso, nom, prenom, appareil, horaire, fait: false };
    agendaMemos.push(nouveauMemo);
    agendaMemoAdding = false;
    renderMemoWidget(iso);
    try{
      const { error } = await sb.from(MEMOS_TABLE).insert(nouveauMemo);
      if(error) throw error;
    }catch(e){
      console.error('Erreur ajout mémo :', e);
      showToast('Erreur : mémo non enregistré (' + (e.message || 'voir console') + ')', true);
    }
  });
}
const AGENDA_CONFIG_TABLE = 'agenda_config';
let _agendaConfigCache = null;
const RDV_SLOT_LABELS = { matin: 'Matin · 10h-12h', apresmidi: 'Après-midi · 12h-18h' };
let agendaRdvs = [];
let currentAgendaRdv = null;

// Colonnes RDV sans les champs lourds (photos/signatures en base64) — utilisé pour
// le chargement de la liste de l'agenda, beaucoup plus rapide. Les champs lourds sont
// chargés à la demande (ensureFullRdvLoaded) uniquement à l'ouverture du détail d'un RDV.
const LIGHT_RDV_COLUMNS = 'app_id,date,creneau,vu,nom,prenom,adresse,adresse2,cp,ville,tel,tel_interlocuteur,type_client,entreprise_nom,entreprise_siret,email,appareil,marque,modele,panne,appareils_supplementaires,intervention_longue,note_technicien,type_rdv,distance_km,lat_rdv,lon_rdv,statut,is_sav,sav_parent_app_id,sav_raison,motif_annulation,email_confirmation_envoye,email_confirmation_erreur,date_absence,heure_absence,commentaire_absence,client_id,created_at,has_plaque_photo,has_photo_absence';

async function ensureFullRdvLoaded(r){
  if(r._fullyLoaded) return;
  try{
    const { data, error } = await sb.from(RDV_TABLE).select('plaque_photo,photo_absence').eq('app_id', r.app_id).single();
    if(error) throw error;
    r.plaque_photo = data.plaque_photo || null;
    r.photo_absence = data.photo_absence || null;
    r._fullyLoaded = true;
  }catch(e){
    console.error('Erreur chargement complet RDV :', e);
  }
}

let _colsConfirmationOk = true;
let rdvsAConfirmer = [];
const RDV_CONFIRM_COLUMNS = ',a_confirmer,confirme_le,confirmation_expire';
// Un RDV pris sur le site tant que le client n'a pas cliqué sur le lien reçu par email
function rdvNonConfirme(r){ return r && r.a_confirmer === true && !r.confirme_le; }

async function loadAgendaFromSupabase(){
  for(let tentative = 1; tentative <= 2; tentative++){
    try{
      let res = await sb
        .from(RDV_TABLE)
        .select(LIGHT_RDV_COLUMNS + (_colsConfirmationOk ? RDV_CONFIRM_COLUMNS : ''))
        .order('date', { ascending: true });
      if(res.error && _colsConfirmationOk && /a_confirmer|confirme_le|confirmation_expire/.test(res.error.message || '')){
        // Script SQL de confirmation pas encore lancé : on charge comme avant
        _colsConfirmationOk = false;
        res = await sb.from(RDV_TABLE).select(LIGHT_RDV_COLUMNS).order('date', { ascending: true });
      }
      if(res.error) throw res.error;
      const tous = res.data || [];
      // Les demandes non confirmées restent hors de l'agenda (et ne créent pas de fiche client)
      rdvsAConfirmer = tous.filter(rdvNonConfirme);
      return tous.filter(r => !rdvNonConfirme(r));
    }catch(e){
      console.error(`Erreur chargement agenda (tentative ${tentative}) :`, e, JSON.stringify(e, Object.getOwnPropertyNames(e)));
      if(tentative === 1){
        // Souvent un simple aléa réseau (réveil de l'appareil, reconnexion en cours) —
        // on laisse une seconde et on retente une fois avant d'afficher une erreur
        await new Promise(resolve => setTimeout(resolve, 1200));
      } else {
        showToast('Connexion au cloud impossible (agenda)', true);
        return [];
      }
    }
  }
}


// Demandes du site en attente de confirmation par email (hors agenda)
function renderRdvsAConfirmer(){
  const box = document.getElementById('agenda-a-confirmer');
  if(!box) return;
  const limite = Date.now() - 4 * 24 * 3600 * 1000; // on n'affiche que les 4 derniers jours
  const liste = (rdvsAConfirmer || []).filter(r => !r.created_at || new Date(r.created_at).getTime() > limite)
    .sort((a, b) => String(b.created_at || '').localeCompare(String(a.created_at || '')));
  if(!liste.length){ box.style.display = 'none'; box.innerHTML = ''; return; }
  const maintenant = Date.now();
  const hh = iso => new Date(iso).toLocaleTimeString('fr-FR', {hour:'2-digit', minute:'2-digit'});
  const lignes = liste.map(r => {
    const exp = r.confirmation_expire ? new Date(r.confirmation_expire).getTime() : 0;
    const enCours = exp > maintenant;
    const statut = enCours ? 'En attente du client, jusqu\'à ' + hh(r.confirmation_expire)
                           : 'Non confirmé, créneau libéré';
    const nom = [r.prenom, r.nom].filter(Boolean).join(' ') || 'Sans nom';
    const adr = [r.adresse, [r.cp, r.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    const quand = (r.date ? dateFrLong(r.date) : '') + (r.creneau ? ' · ' + (r.creneau === 'matin' ? 'matin' : 'après-midi') : '');
    return '<div style="display:flex;align-items:center;justify-content:space-between;gap:0.6rem;padding:0.5rem 0;border-top:1px solid var(--border);">'
      + '<div style="min-width:0;flex:1 1 auto;">'
      + '<div style="font-size:0.88rem;font-weight:700;overflow-wrap:anywhere;">' + escapeHtml(nom) + (r.appareil ? ' <span style="font-weight:400;color:var(--text-muted);">· ' + escapeHtml(r.appareil) + '</span>' : '') + '</div>'
      + '<div style="font-size:0.78rem;color:var(--text-muted);">' + escapeHtml(quand) + '</div>'
      + (r.tel ? '<div style="font-size:0.8rem;margin-top:0.15rem;">Tél : <a href="tel:' + escapeHtml(String(r.tel).replace(/[^0-9+]/g,'')) + '" style="color:inherit;font-weight:600;">' + escapeHtml(r.tel) + '</a></div>' : '')
      + (r.email ? '<div style="font-size:0.8rem;overflow-wrap:anywhere;">Email : ' + escapeHtml(r.email) + '</div>' : '')
      + (adr ? '<div style="font-size:0.8rem;overflow-wrap:anywhere;">Adresse : ' + escapeHtml(adr) + '</div>' : '')
      + '<div style="font-size:0.78rem;color:' + (enCours ? 'var(--accent,#f5a623)' : 'var(--text-muted)') + ';">' + statut + '</div>'
      + '</div>'
      + '<button type="button" class="btn btn-outline" data-confirmer-rdv="' + escapeHtml(r.app_id) + '" style="flex:0 0 auto;padding:0.4rem 0.8rem;font-size:0.8rem;">Confirmer</button>'
      + '</div>';
  }).join('');
  box.innerHTML = '<div style="font-weight:700;font-size:0.88rem;margin-bottom:0.2rem;">Demandes à confirmer (' + liste.length + ')</div>'
    + '<div style="font-size:0.76rem;color:var(--text-muted);margin-bottom:0.2rem;">Le client doit cliquer sur le lien reçu par email. Elles n\'apparaissent pas dans l\'agenda tant qu\'elles ne sont pas confirmées.</div>'
    + lignes;
  box.style.display = 'block';
  box.querySelectorAll('[data-confirmer-rdv]').forEach(btn => btn.addEventListener('click', () => confirmerRdvManuellement(btn.getAttribute('data-confirmer-rdv'), btn)));
}

// Confirmation à la main (par exemple le client a appelé) : le RDV rejoint l'agenda et le client reçoit l'email habituel
async function confirmerRdvManuellement(appId, btn){
  const r = (rdvsAConfirmer || []).find(x => x.app_id === appId);
  if(!r) return;
  if(btn){ btn.disabled = true; btn.textContent = 'Confirmation…'; }
  try{
    const { error } = await sb.from(RDV_TABLE).update({ confirme_le: new Date().toISOString() }).eq('app_id', appId);
    if(error) throw error;
    try{
      await sb.functions.invoke('send-rdv-confirmation', { body: {
        app_id: r.app_id, nom: r.nom, prenom: r.prenom, email: r.email, tel: r.tel,
        date: r.date, creneau: r.creneau, adresse: r.adresse, cp: r.cp, ville: r.ville,
        appareil: r.appareil, panne: r.panne } });
    }catch(e){ console.error('Email après confirmation manuelle :', e); }
    showToast('Rendez-vous confirmé');
    await renderAgenda();
  }catch(e){
    console.error('Erreur confirmation manuelle :', e);
    showToast('Confirmation impossible', true);
    if(btn){ btn.disabled = false; btn.textContent = 'Confirmer'; }
  }
}

function dateFrLong(iso){
  if(!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('fr-FR', {weekday:'long', day:'numeric', month:'long'});
}

// ==================== AGENDA JOUR PAR JOUR ====================
let agendaDayOffset = 0; // 0 = aujourd'hui, +1 = demain, etc.
const DAY_NAMES_LONG = ['Dimanche','Lundi','Mardi','Mercredi','Jeudi','Vendredi','Samedi'];
const MONTH_NAMES = ['jan.','fév.','mar.','avr.','mai','jun.','jul.','aoû.','sep.','oct.','nov.','déc.'];

function getDisplayDate(offset){
  const d = new Date();
  d.setHours(0,0,0,0);
  d.setDate(d.getDate() + offset);
  return d;
}

async function renderAgenda(){
  [agendaRdvs, agendaMemos] = await Promise.all([
    loadAgendaFromSupabase(),
    loadMemosFromSupabase()
  ]);
  updateAgendaBadge();
  renderAgendaList();
  renderRdvsAConfirmer();
  rattacherRdvsAuxClients();
}

// Les RDV pris depuis le site public n'ont pas de fiche client : on la crée (ou on retrouve
// celle qui existe déjà par téléphone/email) et on lie le RDV, pour les retrouver dans Clients.
let _rattachementRdvEnCours = false;
async function rattacherRdvsAuxClients(){
  if(_rattachementRdvEnCours) return 0;
  // Un RDV est à rattacher s'il n'a pas de client_id, OU si son client_id pointe vers une fiche qui n'existe plus
  const idsExistants = new Set((allClients || []).map(c => c.app_id));
  const verifOrphelins = idsExistants.size > 0;
  const aTraiter = agendaRdvs.filter(r =>
    r.statut !== 'annule' && (r.nom || r.prenom || r.tel || r.email) &&
    (!r.client_id || (verifOrphelins && !idsExistants.has(r.client_id))));
  if(!aTraiter.length) return 0;
  _rattachementRdvEnCours = true;
  let crees = 0, echecs = 0;
  try{
    for(const r of aTraiter){
      const clientId = await findOrCreateClient(r.nom, r.prenom, r.tel, r.email, r.adresse, r.cp, r.ville);
      if(!clientId){ echecs++; console.error('Rattachement impossible pour le RDV', r.app_id, r.nom, r.prenom); continue; }
      const { error } = await sb.from(RDV_TABLE).update({ client_id: clientId }).eq('app_id', r.app_id);
      if(error){ echecs++; console.error('Mise à jour client_id RDV échouée :', error); continue; }
      r.client_id = clientId;
      crees++;
    }
    if(typeof loadClients === 'function') await loadClients();
  }catch(e){
    console.error('Erreur rattachement RDV → clients :', e);
  }
  _rattachementRdvEnCours = false;
  if(echecs) showToast(`${echecs} RDV n'ont pas pu être rattachés à une fiche client (voir console)`, true);
  return crees;
}

function updateAgendaBadge(){
  const badge = document.getElementById('agenda-badge-nouveaux');
  if(!badge) return;
  const nb = agendaRdvs.filter(r => !r.vu && r.statut !== 'annule' && r.statut !== 'effectue').length;
  if(nb > 0){
    badge.textContent = nb > 9 ? '9+' : String(nb);
    badge.style.display = 'flex';
  } else {
    badge.style.display = 'none';
  }
}

function renderAgendaList(){
  const grid = document.getElementById('agenda-week-grid');
  const emptyEl = document.getElementById('agenda-empty-msg');
  const label = document.getElementById('agenda-week-label-text');
  const labelWrap = document.getElementById('agenda-week-label');
  const dayBadge = document.getElementById('agenda-day-badge-nouveaux');
  const sublabel = document.getElementById('agenda-day-sublabel');
  if(!grid) return;

  const d = getDisplayDate(agendaDayOffset);
  const iso = dateToLocalISO(d);
  const todayStr = todayISO();
  const params = _agendaConfigCache || { matinDebut:'08:00', matinFin:'12:00', amDebut:'12:00', amFin:'18:00' };

  // Label du jour
  const isToday = iso === todayStr;
  const isTomorrow = agendaDayOffset === 1;
  let dayPrefix = isToday ? 'Aujourd\'hui' : isTomorrow ? 'Demain' : DAY_NAMES_LONG[d.getDay()];
  label.textContent = dayPrefix;
  labelWrap.style.color = isToday ? 'var(--orange)' : 'var(--text)';
  sublabel.textContent = `${d.getDate()} ${MONTH_NAMES[d.getMonth()]} ${d.getFullYear()}`;

  const isBlocked = isDateBlocked(iso);
  renderMemoWidget(iso);
  const dayRdvs = agendaRdvs.filter(r => r.date === iso && r.statut !== 'annule');
  const nbNouveauxJour = dayRdvs.filter(r => !r.vu && r.statut !== 'effectue').length;
  if(nbNouveauxJour > 0){
    dayBadge.textContent = nbNouveauxJour > 9 ? '9+' : String(nbNouveauxJour);
    dayBadge.style.display = 'flex';
  } else {
    dayBadge.style.display = 'none';
  }
  const sortByTournee = (a,b) => {
    const oa = a.ordre_tournee, ob = b.ordre_tournee;
    if(oa == null && ob == null) return 0;
    if(oa == null) return 1;
    if(ob == null) return -1;
    return oa - ob;
  };
  const matinRdvs = dayRdvs.filter(r => r.creneau === 'matin').sort(sortByTournee);
  const amRdvs    = dayRdvs.filter(r => r.creneau !== 'matin').sort(sortByTournee);

  // Places restantes par créneau (quotas configurés dans Réglages, différents le samedi)
  const isSamedi = d.getDay() === 6;
  const quotaMatinJour = isSamedi ? (params.quotaMatinSam ?? 2) : (params.quotaMatin ?? 2);
  const quotaAmJour    = isSamedi ? (params.quotaAMSam ?? 2)    : (params.quotaAM ?? 4);
  const usedMatin = sommePoidsRdv(matinRdvs);
  const usedAm    = sommePoidsRdv(amRdvs);
  const restantMatin = Math.max(0, quotaMatinJour - usedMatin);
  const restantAm    = Math.max(0, quotaAmJour - usedAm);
  const capaciteHtml = `<div style="display:flex;gap:0.6rem;margin-bottom:0.7rem;">
    <div style="flex:1;background:rgba(255,255,255,0.03);border:1px solid var(--border);border-radius:8px;padding:0.5rem 0.7rem;">
      <div style="font-size:0.72rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.03em;">Matin</div>
      <div style="font-size:0.9rem;font-weight:600;margin-top:0.15rem;">${usedMatin}/${quotaMatinJour} place${quotaMatinJour>1?'s':''}${usedMatin !== matinRdvs.length ? ' <span style="font-weight:400;font-size:0.75rem;color:var(--text-muted);">(' + matinRdvs.length + ' RDV)</span>' : ''}</div>
      <div style="font-size:0.78rem;color:${restantMatin > 0 ? 'var(--green,#3fbf6f)' : 'var(--red,#e0584f)'};margin-top:0.1rem;">${restantMatin > 0 ? restantMatin + ' place' + (restantMatin>1?'s':'') + ' restante' + (restantMatin>1?'s':'') : (quotaMatinJour === 0 ? 'Fermé' : 'Complet')}</div>
    </div>
    <div style="flex:1;background:rgba(255,255,255,0.03);border:1px solid var(--border);border-radius:8px;padding:0.5rem 0.7rem;">
      <div style="font-size:0.72rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.03em;">Après-midi</div>
      <div style="font-size:0.9rem;font-weight:600;margin-top:0.15rem;">${usedAm}/${quotaAmJour} place${quotaAmJour>1?'s':''}${usedAm !== amRdvs.length ? ' <span style="font-weight:400;font-size:0.75rem;color:var(--text-muted);">(' + amRdvs.length + ' RDV)</span>' : ''}</div>
      <div style="font-size:0.78rem;color:${restantAm > 0 ? 'var(--green,#3fbf6f)' : 'var(--red,#e0584f)'};margin-top:0.1rem;">${restantAm > 0 ? restantAm + ' place' + (restantAm>1?'s':'') + ' restante' + (restantAm>1?'s':'') : (quotaAmJour === 0 ? 'Fermé' : 'Complet')}</div>
    </div>
  </div>`;

  // RDV annulés des dernières 24h pour ce jour
  const now = new Date();
  const annulesRecents = agendaRdvs.filter(r => {
    if(r.date !== iso || r.statut !== 'annule') return false;
    if(!r.updated_at) return true; // si pas de date, afficher quand même
    const diffH = (now - new Date(r.updated_at)) / (1000 * 60 * 60);
    return diffH <= 24;
  });

  const makeCard = r => {
    const typeLabel = r.type_rdv === 'pose_piece' ? 'Pose pièce' : r.type_rdv === 'sav' ? 'SAV' : 'Diagnostic';
    const doneLabel = r.statut === 'effectue' ? '<span class="badge green" style="font-size:0.7rem;">Effectué</span>' : '';
    const nouveauLabel = (!r.vu && r.statut !== 'annule' && r.statut !== 'effectue') ? '<span style="display:inline-block;width:9px;height:9px;border-radius:50%;background:var(--red,#e0584f);flex-shrink:0;"></span>' : '';
    let nbAppareilsSup = 0;
    if(r.appareils_supplementaires){
      try{ const sup = JSON.parse(r.appareils_supplementaires); if(Array.isArray(sup)) nbAppareilsSup = sup.length; }catch(e){}
    }
    const longueLabel = r.intervention_longue ? `<span class="badge" style="background:rgba(245,166,35,0.18);color:#f5a623;font-size:0.68rem;">Longue (2)</span>` : '';
    const multiLabel = nbAppareilsSup > 0 ? `<span class="badge" style="background:rgba(26,115,200,0.18);color:var(--blue);font-size:0.68rem;">+${nbAppareilsSup} appareil${nbAppareilsSup>1?'s':''}</span>` : '';
    const borderColor = r.statut === 'effectue' ? '#4caf50' : 'var(--orange)';
    const bgColor = r.statut === 'effectue' ? 'rgba(76,175,80,0.06)' : 'rgba(245,166,35,0.07)';
    return `<div class="list-item agenda-rdv-chip" data-rdv-id="${escapeHtml(r.app_id)}"
      style="cursor:pointer;border-left:4px solid ${borderColor};background:${bgColor};${r.statut==='effectue'?'opacity:0.7;':''}padding:0.6rem 0.8rem;margin-bottom:0.5rem;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
        <strong style="font-size:0.95rem;">${escapeHtml([r.prenom,r.nom].filter(Boolean).join(' ')||'—')}</strong>
        <div style="display:flex;gap:0.3rem;align-items:center;">${nouveauLabel}${longueLabel}${multiLabel}${doneLabel}</div>
      </div>
      <div style="font-size:0.82rem;color:var(--text-muted);margin-top:0.2rem;">${escapeHtml(r.appareil||'')}${r.ville?' — '+escapeHtml(r.ville):''}</div>
      ${typeLabel ? `<div style="font-size:0.75rem;color:var(--text-muted);margin-top:0.2rem;">${typeLabel}</div>` : ''}
    </div>`;
  };

  let html = '';

  html += capaciteHtml;

  if(isBlocked){
    html = `<div style="text-align:center;padding:0.6rem 0.5rem;color:#e0584f;font-size:0.82rem;background:rgba(224,88,79,0.08);border-radius:8px;margin-bottom:0.5rem;">Jour fermé — vos RDV restent visibles</div>`;
  }

  if(!dayRdvs.length){
    html += `<div style="text-align:center;padding:1.5rem 1rem;color:var(--text-muted);font-size:0.9rem;">Aucun rendez-vous ce jour.</div>`;
  } else {
    if(matinRdvs.length){
      html += `<div class="agenda-slot-label" style="font-size:0.8rem;margin-bottom:0.4rem;">Matin · ${params.matinDebut}–${params.matinFin}</div>`;
      html += matinRdvs.map(makeCard).join('');
    }
    if(amRdvs.length){
      if(matinRdvs.length) html += '<hr class="agenda-slot-sep" style="margin:0.6rem 0;">';
      html += `<div class="agenda-slot-label" style="font-size:0.8rem;margin-bottom:0.4rem;">Après-midi · ${params.amDebut}–${params.amFin}</div>`;
      html += amRdvs.map(makeCard).join('');
    }
  }

  grid.innerHTML = html;

  // Section RDV annulés récents
  if(annulesRecents.length){
    const annuleSection = document.createElement('div');
    annuleSection.style.cssText = 'margin-top:1rem;border-top:1px dashed rgba(224,88,79,0.3);padding-top:0.8rem;';
    annuleSection.innerHTML = `
      <div style="font-size:0.75rem;font-weight:700;letter-spacing:0.07em;color:#e0584f;margin-bottom:0.5rem;text-transform:uppercase;">Annulés récemment</div>
      ${annulesRecents.map(r => `
        <div class="list-item" data-rdv-id="${escapeHtml(r.app_id)}" style="cursor:pointer;border-left:4px solid #e0584f;background:rgba(224,88,79,0.06);opacity:0.85;padding:0.6rem 0.8rem;margin-bottom:0.4rem;">
          <div style="display:flex;justify-content:space-between;align-items:center;">
            <strong style="font-size:0.9rem;">${escapeHtml([r.prenom,r.nom].filter(Boolean).join(' ')||'—')}</strong>
            <span style="font-size:0.72rem;color:#e0584f;">Annulé</span>
          </div>
          <div style="font-size:0.82rem;color:var(--text-muted);margin-top:0.15rem;">${escapeHtml(r.appareil||'')}${r.tel ? ' · '+escapeHtml(r.tel) : ''}</div>
        </div>`).join('')}`;
    annuleSection.querySelectorAll('[data-rdv-id]').forEach(chip => {
      chip.addEventListener('click', e => { e.stopPropagation(); showAgendaDetail(chip.dataset.rdvId); });
    });
    grid.appendChild(annuleSection);
  }

  emptyEl.style.display = 'none';

  grid.querySelectorAll('[data-rdv-id]').forEach(chip => {
    chip.addEventListener('click', e => {
      e.stopPropagation();
      showAgendaDetail(chip.dataset.rdvId);
    });
  });

  initAgendaSwipe();
}

// --- Navigation jour ---
document.getElementById('agenda-prev-week').addEventListener('click', () => {
  agendaDayOffset--;
  renderAgendaList();
});
document.getElementById('agenda-next-week').addEventListener('click', () => {
  agendaDayOffset++;
  renderAgendaList();
});
document.getElementById('agenda-today-btn').addEventListener('click', () => {
  agendaDayOffset = 0;
  renderAgendaList();
});

// --- Swipe tactile ---
function initAgendaSwipe(){
  const container = document.getElementById('agenda-week-container');
  if(!container || container._swipeInit) return;
  container._swipeInit = true;
  let startX = 0;
  container.addEventListener('touchstart', e => { startX = e.touches[0].clientX; }, { passive: true });
  container.addEventListener('touchend', e => {
    const diff = startX - e.changedTouches[0].clientX;
    if(Math.abs(diff) > 50){
      if(diff > 0) agendaDayOffset++;
      else agendaDayOffset--;
      renderAgendaList();
    }
  }, { passive: true });
}

// ---------- Statistiques ----------
const URSSAF_TAUX = 0.20;

// Mois choisi dans le sélecteur de stats : [année, mois 0-11] (mois en cours si vide)
function statsMoisChoisi(){
  const v = (document.getElementById('stats-month') || {}).value || '';
  const mt = /^(\d{4})-(\d{2})$/.exec(v);
  if(mt) return [parseInt(mt[1], 10), parseInt(mt[2], 10) - 1];
  const now = new Date();
  return [now.getFullYear(), now.getMonth()];
}

function getStatsDateRange(period){
  const now = new Date();
  let start, end;
  if(period === 'month'){
    start = new Date(now.getFullYear(), now.getMonth(), 1);
    end = new Date(now.getFullYear(), now.getMonth() + 1, 0);
  } else if(period === 'last_month'){
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    end = new Date(now.getFullYear(), now.getMonth(), 0);
  } else if(period === 'year'){
    start = new Date(now.getFullYear(), 0, 1);
    end = new Date(now.getFullYear(), 11, 31);
  } else if(period === 'pick'){
    const [y, m] = statsMoisChoisi();
    start = new Date(y, m, 1);
    end = new Date(y, m + 1, 0);
  } else {
    return null; // 'all'
  }
  const toISO = d => dateToLocalISO(d);
  return { start: toISO(start), end: toISO(end) };
}

function getPreviousStatsRange(period){
  const now = new Date();
  let start, end;
  if(period === 'month'){
    start = new Date(now.getFullYear(), now.getMonth() - 1, 1);
    end = new Date(now.getFullYear(), now.getMonth(), 0);
  } else if(period === 'last_month'){
    start = new Date(now.getFullYear(), now.getMonth() - 2, 1);
    end = new Date(now.getFullYear(), now.getMonth() - 1, 0);
  } else if(period === 'year'){
    start = new Date(now.getFullYear() - 1, 0, 1);
    end = new Date(now.getFullYear() - 1, 11, 31);
  } else if(period === 'pick'){
    const [y, m] = statsMoisChoisi();
    start = new Date(y, m - 1, 1);
    end = new Date(y, m, 0);
  } else {
    return null; // 'all' -> pas de comparaison possible
  }
  const toISO = d => dateToLocalISO(d);
  return { start: toISO(start), end: toISO(end) };
}

function renderTrend(elId, current, previous){
  const el = document.getElementById(elId);
  if(!el) return;
  if(previous === null){ el.textContent = ''; return; }
  if(previous === 0){
    el.textContent = current > 0 ? 'nouveau' : '';
    el.style.color = 'var(--text-muted)';
    return;
  }
  const pct = Math.round(((current - previous) / previous) * 100);
  if(pct === 0){ el.textContent = '= vs période précédente'; el.style.color = 'var(--text-muted)'; return; }
  el.textContent = (pct > 0 ? '▲ +' : '▼ ') + pct + '% vs période précédente';
  el.style.color = pct > 0 ? 'var(--green,#3fbf6f)' : 'var(--red,#e05252)';
}

function formatEur(n){
  return (Math.round(n * 100) / 100).toLocaleString('fr-FR', { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + ' €';
}

async function renderStats(){
  const period = document.getElementById('stats-period').value;
  const range = getStatsDateRange(period);
  const prevRange = getPreviousStatsRange(period);

  if(!_agendaConfigCache){ try{ await getAgendaParams(); }catch(e){} }
  const urssafTauxPct = (_agendaConfigCache && _agendaConfigCache.urssafTaux != null ? _agendaConfigCache.urssafTaux : 20);
  const urssafTaux = urssafTauxPct / 100;
  const urssafTauxLabel = document.getElementById('stat-urssaf-taux');
  if(urssafTauxLabel) urssafTauxLabel.textContent = urssafTauxPct;

  // Stats : uniquement les dossiers réellement facturés (payés en totalité ou avec acompte) — les devis seuls ne comptent jamais
  const candidats = reports.filter(r => !r._isDraft && r.date && !['Non_paye','Gratuit'].includes(r['paiement-statut']));
  const filtered = range
    ? candidats.filter(r => r.date >= range.start && r.date <= range.end)
    : candidats;
  const prevFiltered = prevRange
    ? candidats.filter(r => r.date >= prevRange.start && r.date <= prevRange.end)
    : null;

  // CA encaissé du jour même — inclut les interventions du jour ET les dossiers plus anciens
  // dont le solde a été encaissé aujourd'hui (ex : lors d'une pose de pièce ultérieure)
  const todayISOStats = todayISO();
  const rapportsAujourdhui = candidats.filter(r => r.date === todayISOStats || r.date_dernier_encaissement === todayISOStats);
  const caAujourdhui = rapportsAujourdhui.reduce((s,r) => s + caEncaisseRapport(r).total, 0);
  const elCaAujourdhui = document.getElementById('stat-ca-aujourdhui');
  if(elCaAujourdhui) elCaAujourdhui.textContent = caAujourdhui.toLocaleString('fr-FR', {minimumFractionDigits:2, maximumFractionDigits:2}) + ' €';

  let totalMo = 0, totalPieces = 0, totalDepl = 0, totalFournisseur = 0, totalLivraison = 0, nbNonReparable = 0, nbPiecesPosees = 0;
  const caParJour = {};
  const marqueCount = {};
  window._diagCout = [];
  filtered.forEach(r => {
    const mo = (parseFloat(r['cout-mo']) || 0) + totalPrestations(r);
    const pieces = parseFloat(r['cout-pieces']) || 0;
    const depl = parseFloat(r['cout-deplacement']) || 0;
    const montantLigne = mo + pieces + depl;
    const remiseMontant = calculerMontantRemise(r);
    const montantNetFacture = Math.max(0, montantLigne - remiseMontant);
    const reste = parseFloat(r['reste-encaisser']) || 0;
    // Ratio réellement encaissé sur ce dossier (1 = tout payé, 0 = rien payé), remise déjà déduite
    const encaisseNet = Math.max(0, montantNetFacture - reste);
    const ratioEncaisse = montantLigne > 0 ? Math.max(0, Math.min(1, encaisseNet / montantLigne)) : 1;

    let moEncaisse = mo * ratioEncaisse;
    let piecesEncaisse = pieces * ratioEncaisse;
    let deplEncaisse = depl * ratioEncaisse;

    const remboursementMontant = parseFloat(r['remboursement-montant']) || 0;
    if(remboursementMontant > 0){
      if(r['remboursement-categorie'] === 'piece') piecesEncaisse = Math.max(0, piecesEncaisse - remboursementMontant);
      else if(r['remboursement-categorie'] === 'mo') moEncaisse = Math.max(0, moEncaisse - remboursementMontant);
      else if(r['remboursement-categorie'] === 'deplacement') deplEncaisse = Math.max(0, deplEncaisse - remboursementMontant);
    }

    totalMo += moEncaisse;
    totalPieces += piecesEncaisse;
    totalDepl += deplEncaisse;
    if(r.date){
      caParJour[r.date] = (caParJour[r.date] || 0) + moEncaisse + piecesEncaisse + deplEncaisse;
    }
    let prixFournisseur = parseFloat(r['prix-fournisseur']) || 0;
    // Coût réel ignoré si les pièces ne sont plus d'actualité : pièces annulées / refusées,
    // ou devis refusé/expiré sans pièce reçue ni posée (ex. dossier assurance refusé)
    if(prixFournisseur > 0){
      const pcs = Array.isArray(r.piecesCommandees) ? r.piecesCommandees : [];
      const toutesRefusees = pcs.length > 0 && pcs.every(p => p.statutClient === 'refusee');
      const dv = (typeof devisLight !== 'undefined' && Array.isArray(devisLight)) ? devisLight.find(d => d.rapport_app_id === r.id) : null;
      const devisMort = dv && (dv.statut_client === 'refuse' || dv.statut_client === 'expire');
      const pieceArrivee = ['recu','posee'].includes(r['piece-suivi-statut']);
      // Devis pas encore accepté (en attente / envoyé) ou rien de facturé sur le dossier : pièce non commandée ou non due
      const devisNonAccepte = dv && dv.statut_client !== 'accepte';
      // Aucune pièce facturée au client, ou devis refusé/expiré : jamais de coût compté (même si la pièce est marquée reçue/posée)
      if(r['piece-suivi-statut'] === 'annulee' || toutesRefusees || devisMort || pieces <= 0 || ((devisNonAccepte || montantLigne <= 0) && !pieceArrivee)) prixFournisseur = 0;
    }
    totalFournisseur += prixFournisseur * ratioEncaisse;
    totalFournisseur += coutPrestations(r) * ratioEncaisse;
    if(prixFournisseur > 0){
      (window._diagCout = window._diagCout || []).push({ r, cout: prixFournisseur * ratioEncaisse, facture: piecesEncaisse, ratio: ratioEncaisse });
    }
    if(prixFournisseur > 0){
      const tarifsStats = (_agendaConfigCache && _agendaConfigCache.tarifsLivraison && _agendaConfigCache.tarifsLivraison.length)
        ? _agendaConfigCache.tarifsLivraison
        : defaultTarifsLivraison();
      const idxLivraisonStats = parseInt(r['livraison'], 10);
      const tarifLivraisonStats = tarifsStats[idxLivraisonStats] ? (parseFloat(tarifsStats[idxLivraisonStats].prix) || 0) : (tarifsStats[0] ? tarifsStats[0].prix : 10);
      totalLivraison += tarifLivraisonStats * ratioEncaisse;
    }
    if(r.statut === 'Non_reparable') nbNonReparable++;
    const marque = (r.marque || '').trim();
    if(marque) marqueCount[marque] = (marqueCount[marque] || 0) + 1;
    // Compte les pièces réellement posées, en réutilisant exactement la même détection
    // que la facturation (buildFactureLignes) — garantit que ce chiffre correspond
    // toujours à ce qui est vraiment facturé, peu importe comment la pièce a été saisie
    // (pose-pièce, stock, commande directe...).
    nbPiecesPosees += buildFactureLignes(r).filter(l => l.designation === 'Pièce').length;
  });

  // Factures complémentaires (pièce ajoutée après coup sur un dossier terminé) : comptées à leur date
  candidats.forEach(r => {
    (Array.isArray(r.complements) ? r.complements : []).forEach(cp => {
      if(range && (!cp.date || cp.date < range.start || cp.date > range.end)) return;
      totalPieces += parseFloat(cp.piece) || 0;
      totalMo += parseFloat(cp.mo) || 0;
      totalDepl += parseFloat(cp.depl) || 0;
      totalFournisseur += parseFloat(cp.cout) || 0;
      if((parseFloat(cp.piece) || 0) > 0) nbPiecesPosees++;
      if(cp.date) caParJour[cp.date] = (caParJour[cp.date] || 0) + (parseFloat(cp.piece)||0) + (parseFloat(cp.mo)||0) + (parseFloat(cp.depl)||0);
    });
  });

  const ca = totalMo + totalPieces + totalDepl;
  const urssaf = ca * urssafTaux;
  const net = ca - totalFournisseur - totalLivraison - urssaf;

  // Meilleure journée (CA encaissé le plus élevé sur une seule date, selon la période sélectionnée)
  let meilleureJourDate = null, meilleureJourMontant = 0;
  Object.keys(caParJour).forEach(date => {
    if(caParJour[date] > meilleureJourMontant){
      meilleureJourMontant = caParJour[date];
      meilleureJourDate = date;
    }
  });

  // Meilleure journée depuis le début (le filtre de période n'a pas d'impact sur cette stat)
  const meilleureDepuisDebut = calculerMeilleureJournee(candidats);

  // Meilleure journée du mois en cours (indépendant de la période sélectionnée)
  const maintenant = new Date();
  const debutMoisCourant = `${maintenant.getFullYear()}-${String(maintenant.getMonth()+1).padStart(2,'0')}-01`;
  const rapportsCeMois = candidats.filter(r => r.date >= debutMoisCourant);
  const meilleureCeMois = calculerMeilleureJournee(rapportsCeMois);

  // Tendance vs période précédente
  let prevCa = null;
  if(prevFiltered){
    prevCa = prevFiltered.reduce((sum, r) => {
      const mo = (parseFloat(r['cout-mo']) || 0) + totalPrestations(r);
      const pieces = parseFloat(r['cout-pieces']) || 0;
      const depl = parseFloat(r['cout-deplacement']) || 0;
      const montantLigne = mo + pieces + depl;
      const remiseMontant = calculerMontantRemise(r);
      const montantNetFacture = Math.max(0, montantLigne - remiseMontant);
      const reste = parseFloat(r['reste-encaisser']) || 0;
      const encaisseNet = Math.max(0, montantNetFacture - reste);
      const ratioEncaisse = montantLigne > 0 ? Math.max(0, Math.min(1, encaisseNet / montantLigne)) : 1;
      const remboursementMontant = parseFloat(r['remboursement-montant']) || 0;
      return sum + Math.max(0, montantLigne * ratioEncaisse - remboursementMontant);
    }, 0);
  }
  renderTrend('stat-nb-trend', filtered.length, prevFiltered ? prevFiltered.length : null);
  renderTrend('stat-ca-trend', ca, prevCa);

  // Panier moyen
  const panierMoyen = filtered.length ? ca / filtered.length : 0;

  // Taux non réparable
  const tauxNonReparable = filtered.length ? Math.round((nbNonReparable / filtered.length) * 100) : 0;

  // Marque la plus fréquente
  let marqueTop = '—';
  let marqueTopCount = 0;
  Object.entries(marqueCount).forEach(([m, c]) => { if(c > marqueTopCount){ marqueTop = m; marqueTopCount = c; } });

  // Taux d'annulation RDV sur la même période
  if(!agendaRdvs.length){ try{ agendaRdvs = await loadAgendaFromSupabase(); }catch(e){} }
  const rdvPeriode = range ? agendaRdvs.filter(r => r.date >= range.start && r.date <= range.end) : agendaRdvs;
  const nbAnnules = rdvPeriode.filter(r => r.statut === 'annule').length;
  const tauxAnnulation = rdvPeriode.length ? Math.round((nbAnnules / rdvPeriode.length) * 100) : 0;

  // Moyenne d'interventions par jour travaillé sur la période (dimanches exclus, jour non travaillé)
  function compterJoursTravailles(dateDebut, dateFin){
    let compte = 0;
    const d = new Date(dateDebut);
    const fin = new Date(dateFin);
    while(d <= fin){
      if(d.getDay() !== 0) compte++; // 0 = dimanche
      d.setDate(d.getDate() + 1);
    }
    return compte;
  }
  let nbJoursPeriode;
  if(range){
    nbJoursPeriode = compterJoursTravailles(range.start, range.end);
  } else if(filtered.length){
    const dates = filtered.map(r => r.date).sort();
    nbJoursPeriode = compterJoursTravailles(dates[0], dates[dates.length-1]);
  } else {
    nbJoursPeriode = 1;
  }
  const moyenneParJour = nbJoursPeriode > 0 ? filtered.length / nbJoursPeriode : 0;

  document.getElementById('stat-nb-interventions').textContent = filtered.length;
  document.getElementById('stat-ca').textContent = formatEur(ca);
  document.getElementById('stat-moyenne-jour').textContent = moyenneParJour.toLocaleString('fr-FR', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
  document.getElementById('stat-nb-pieces-posees').textContent = nbPiecesPosees;
  if(meilleureJourDate){
    document.getElementById('stat-meilleure-journee-montant').textContent = formatEur(meilleureJourMontant);
    document.getElementById('stat-meilleure-journee-date').textContent = dateFrLong(meilleureJourDate);
  } else {
    document.getElementById('stat-meilleure-journee-montant').textContent = '—';
    document.getElementById('stat-meilleure-journee-date').textContent = '';
  }
  if(meilleureDepuisDebut.date){
    document.getElementById('stat-meilleure-debut-montant').textContent = formatEur(meilleureDepuisDebut.montant);
    document.getElementById('stat-meilleure-debut-date').textContent = dateFrLong(meilleureDepuisDebut.date);
  } else {
    document.getElementById('stat-meilleure-debut-montant').textContent = '—';
    document.getElementById('stat-meilleure-debut-date').textContent = '';
  }
  if(meilleureCeMois.date){
    document.getElementById('stat-meilleure-mois-montant').textContent = formatEur(meilleureCeMois.montant);
    document.getElementById('stat-meilleure-mois-date').textContent = dateFrLong(meilleureCeMois.date);
  } else {
    document.getElementById('stat-meilleure-mois-montant').textContent = '—';
    document.getElementById('stat-meilleure-mois-date').textContent = '';
  }
  document.getElementById('stat-panier-moyen').textContent = formatEur(panierMoyen);
  document.getElementById('stat-taux-non-reparable').textContent = tauxNonReparable + ' %';
  document.getElementById('stat-taux-annulation').textContent = tauxAnnulation + ' %';
  document.getElementById('stat-marque-frequente').textContent = marqueTopCount > 0 ? `${marqueTop} (${marqueTopCount})` : '—';
  document.getElementById('stat-mo').textContent = formatEur(totalMo);
  document.getElementById('stat-pieces-facturees').textContent = formatEur(totalPieces);
  document.getElementById('stat-deplacement').textContent = formatEur(totalDepl);
  document.getElementById('stat-cout-fournisseur').textContent = formatEur(totalFournisseur + totalLivraison);
  (function(){
    const box = document.getElementById('stat-cout-diag');
    if(!box) return;
    const lignes = (window._diagCout || []).filter(d => d.cout > d.facture + 0.01)
      .sort((x,y) => (y.cout - y.facture) - (x.cout - x.facture));
    box.innerHTML = lignes.length
      ? `<details style="margin-top:0.5rem;"><summary style="cursor:pointer;color:#f5a623;font-size:0.85rem;">${lignes.length} dossier(s) où le coût fournisseur dépasse la pièce facturée</summary>`
        + lignes.map(d => `<div style="font-size:0.8rem;padding:0.25rem 0;border-bottom:1px solid var(--border);display:flex;justify-content:space-between;gap:0.5rem;"><span>${escapeHtml(((d.r.prenom||'') + ' ' + (d.r.nom||'')).trim() || 'Client')} · ${escapeHtml(d.r.date||'')} · ${escapeHtml(d.r['paiement-statut']||'')}${d.r['piece-suivi-statut'] ? ' · ' + escapeHtml(d.r['piece-suivi-statut']) : ''}</span><span>coût ${d.cout.toFixed(2)} € / facturé ${d.facture.toFixed(2)} €</span></div>`).join('')
        + `</details>`
      : '';
  })();
  document.getElementById('stat-urssaf').textContent = formatEur(urssaf);
  document.getElementById('stat-net').textContent = formatEur(net);

  document.getElementById('stats-no-data-msg').style.display = filtered.length ? 'none' : 'block';
  renderStatsHeatmap(filtered);
}

// ---------- Heatmap des interventions par ville ----------
const villeCoordsCache = {};
let statsHeatMap = null;
let statsHeatMapDejaCentree = false;
let statsHeatLayer = null;

async function geocodeVille(ville){
  const key = ville.trim().toLowerCase();
  if(villeCoordsCache[key] !== undefined) return villeCoordsCache[key];
  try{
    const res = await fetch(`https://data.geopf.fr/geocodage/completion/?text=${encodeURIComponent(ville + ', France')}&type=StreetAddress&maximumResponses=1&terr=METROPOLE`);
    const data = await res.json();
    const point = data.results && data.results[0];
    const lat = point ? parseFloat(point.y) : null;
    const lon = point ? parseFloat(point.x) : null;
    // Filet de sécurité : rejeter tout résultat hors de la France métropolitaine
    // (évite qu'une ville mal orthographiée ne pointe vers un DOM-TOM et déforme la carte)
    const dansMetropole = lat != null && lon != null && lat >= 41 && lat <= 51.5 && lon >= -5.5 && lon <= 9.7;
    if(dansMetropole){
      villeCoordsCache[key] = { lat, lon };
    } else {
      villeCoordsCache[key] = null;
    }
  }catch(e){
    villeCoordsCache[key] = null;
  }
  return villeCoordsCache[key];
}

async function renderStatsHeatmap(filtered){
  const container = document.getElementById('stats-heatmap-container');
  if(!container) return;
  try{ await chargerLib('carte'); }catch(e){ return; }
  if(typeof L === 'undefined') return;

  if(!statsHeatMap){
    statsHeatMap = L.map(container, { attributionControl: false }).setView([LENS_COORDS.lat, LENS_COORDS.lon], 10);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(statsHeatMap);
  }
  statsHeatMap.invalidateSize();

  // Compter les interventions par ville
  const parVille = {};
  filtered.forEach(r => {
    const ville = (r.ville || '').trim();
    if(!ville) return;
    parVille[ville] = (parVille[ville] || 0) + 1;
  });

  const villes = Object.keys(parVille);

  // Top 3 des villes les plus desservies
  const topVillesDiv = document.getElementById('stats-top-villes');
  if(topVillesDiv){
    const top3 = [...villes].sort((a,b) => parVille[b] - parVille[a]).slice(0,3);
    if(top3.length){
      topVillesDiv.innerHTML = top3.map((v,i) => `
        <div style="display:flex;justify-content:space-between;align-items:center;padding:0.4rem 0;${i < top3.length-1 ? 'border-bottom:1px solid var(--border);' : ''}">
          <span style="font-size:0.85rem;"><strong style="color:var(--orange);">${i+1}.</strong> ${escapeHtml(v)}</span>
          <span style="font-size:0.85rem;color:var(--text-muted);">${parVille[v]} intervention${parVille[v]>1?'s':''}</span>
        </div>`).join('');
    } else {
      topVillesDiv.innerHTML = '';
    }
  }

  if(!villes.length){
    if(statsHeatLayer){ statsHeatMap.removeLayer(statsHeatLayer); statsHeatLayer = null; }
    return;
  }

  const coordsResults = await Promise.all(villes.map(v => geocodeVille(v)));
  const points = [];
  villes.forEach((v, i) => {
    const c = coordsResults[i];
    if(c) points.push([c.lat, c.lon, parVille[v]]);
  });

  if(statsHeatLayer) statsHeatMap.removeLayer(statsHeatLayer);
  if(points.length){
    statsHeatMap.invalidateSize();
    statsHeatLayer = L.heatLayer(points, { radius: 35, blur: 25, maxZoom: 13, max: Math.max(...points.map(p => p[2])) }).addTo(statsHeatMap);
    if(!statsHeatMapDejaCentree){
      const bounds = L.latLngBounds(points.map(p => [p[0], p[1]]));
      statsHeatMap.fitBounds(bounds, { padding: [30,30], maxZoom: 12 });
      statsHeatMapDejaCentree = true;
    }
  }
  setTimeout(() => statsHeatMap.invalidateSize(), 200);
}

document.getElementById('stats-period').addEventListener('change', () => {
  const pick = document.getElementById('stats-period').value === 'pick';
  const mi = document.getElementById('stats-month');
  mi.style.display = pick ? 'inline-block' : 'none';
  if(pick && !mi.value){
    const now = new Date();
    mi.value = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0');
  }
  statsHeatMapDejaCentree = false;
  renderStats();
});
document.getElementById('stats-month').addEventListener('change', () => {
  statsHeatMapDejaCentree = false;
  renderStats();
});

// ---------- Stock (embarqué + pièces commandées) ----------
let stockEmbarque = [];
let stockPieces = [];
let editingStockType = null; // 'embarque' | 'pieces'
let editingStockAppId = null;
let editingStockReturnView = 'view-stock-embarque';

async function loadStockEmbarque(){
  try{
    const { data, error } = await sb.from('stock_embarque').select('*').order('nom', { ascending: true });
    if(error) throw error;
    return data || [];
  }catch(e){
    console.error('Erreur chargement stock véhicule :', e);
    showToast('Connexion au cloud impossible (stock véhicule)', true);
    return [];
  }
}

async function loadStockPieces(){
  try{
    const { data, error } = await sb.from('stock_pieces').select('*').order('created_at', { ascending: false });
    if(error) throw error;
    return data || [];
  }catch(e){
    console.error('Erreur chargement stock pièces :', e);
    showToast('Connexion au cloud impossible (stock pièces)', true);
    return [];
  }
}

let stockAtelier = [];
let stockAtelierCategories = [];
let currentStockAtelierCategorieId = null; // null = "Sans catégorie", sinon app_id de la catégorie

async function loadStockAtelierCategories(){
  try{
    const { data, error } = await sb.from('stock_atelier_categories').select('*').order('nom', { ascending: true });
    if(error) throw error;
    return data || [];
  }catch(e){
    console.error('Erreur chargement catégories stock atelier :', e);
    return [];
  }
}

function renderStockAtelierCategoriesGrid(){
  const grid = document.getElementById('stock-atelier-categories-grid');
  if(!grid) return;

  const boites = stockAtelierCategories.map(cat => {
    const pieces = stockAtelier.filter(p => p.categorie_id === cat.app_id);
    const nbAlerte = pieces.filter(p => (p.quantite ?? 0) <= (p.seuil_alerte ?? 0)).length;
    return { id: cat.app_id, nom: cat.nom, nb: pieces.length, nbAlerte, logo: cat.logo_base64 || null };
  });
  const sansCategorie = stockAtelier.filter(p => !p.categorie_id);
  const nbAlerteSansCategorie = sansCategorie.filter(p => (p.quantite ?? 0) <= (p.seuil_alerte ?? 0)).length;

  const renderBoite = (id, nom, nb, nbAlerte, logo) => `
    <div class="stock-atelier-boite" data-cat-id="${id === null ? '' : escapeHtml(id)}" style="position:relative;border:1px solid var(--border);border-radius:12px;padding:1rem 0.8rem;text-align:center;cursor:pointer;background:rgba(255,255,255,0.02);${nbAlerte ? 'border-color:#e05252;' : ''}">
      ${id !== null ? `<span class="stock-atelier-boite-delete" data-cat-id="${escapeHtml(id)}" data-cat-nom="${escapeHtml(nom)}" style="position:absolute;top:0.3rem;right:0.4rem;color:var(--text-muted);font-size:0.9rem;cursor:pointer;padding:0.1rem 0.3rem;">✕</span>` : ''}
      ${logo ? `<img src="${logo}" style="width:40px;height:40px;object-fit:contain;margin-bottom:0.3rem;border-radius:6px;">` : ``}
      <div style="font-weight:600;font-size:0.88rem;margin-bottom:0.2rem;">${escapeHtml(nom)}</div>
      <div style="font-size:0.78rem;color:var(--text-muted);">${nb} pièce${nb>1?'s':''}${nbAlerte ? ' ·'+nbAlerte : ''}</div>
    </div>`;

  grid.innerHTML = boites.map(b => renderBoite(b.id, b.nom, b.nb, b.nbAlerte, b.logo)).join('')
    + (sansCategorie.length ? renderBoite(null, 'Sans catégorie', sansCategorie.length, nbAlerteSansCategorie, null) : '');

  grid.querySelectorAll('.stock-atelier-boite').forEach(el => {
    el.addEventListener('click', () => {
      openStockAtelierCategorie(el.dataset.catId || null);
    });
  });
  grid.querySelectorAll('.stock-atelier-boite-delete').forEach(el => {
    el.addEventListener('click', async (e) => {
      e.stopPropagation();
      await supprimerCategorieAtelier(el.dataset.catId, el.dataset.catNom);
    });
  });
}

document.getElementById('stock-atelier-changer-logo-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  const catId = e.target.dataset.catId;
  if(!file || !catId) return;
  try{
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const logoCompresse = await recompressDataUrl(dataUrl, 200, 0.85);
    const { error } = await sb.from('stock_atelier_categories').update({ logo_base64: logoCompresse }).eq('app_id', catId);
    if(error) throw error;
    const cat = stockAtelierCategories.find(c => c.app_id === catId);
    if(cat) cat.logo_base64 = logoCompresse;
    const logoImg = document.getElementById('stock-atelier-categorie-logo-img');
    logoImg.src = logoCompresse;
    logoImg.style.display = 'block';
    showToast('Logo mis à jour');
  }catch(err){
    console.error('Erreur changement logo catégorie :', err);
    showToast('Échec de l\'import du logo', true);
  }
});

async function supprimerCategorieAtelier(categorieId, nom){
  if(!confirm(`Supprimer la catégorie "${nom}" ? Les pièces qu'elle contient ne seront pas supprimées, elles basculeront dans "Sans catégorie".`)) return;
  try{
    const { error: errUpdate } = await sb.from('stock_atelier').update({ categorie_id: null }).eq('categorie_id', categorieId);
    if(errUpdate) throw errUpdate;
    const { error: errDelete } = await sb.from('stock_atelier_categories').delete().eq('app_id', categorieId);
    if(errDelete) throw errDelete;
    stockAtelier.forEach(p => { if(p.categorie_id === categorieId) p.categorie_id = null; });
    stockAtelierCategories = stockAtelierCategories.filter(c => c.app_id !== categorieId);
    renderStockAtelierCategoriesGrid();
    peuplerSelectCategorieAtelier();
    showToast('Catégorie supprimée');
  }catch(e){
    console.error('Erreur suppression catégorie :', e);
    showToast('Échec de la suppression', true);
  }
}

function openStockAtelierCategorie(categorieId){
  currentStockAtelierCategorieId = categorieId;
  const cat = categorieId ? stockAtelierCategories.find(c => c.app_id === categorieId) : null;
  document.getElementById('stock-atelier-categorie-titre').textContent = cat ? cat.nom : 'Sans catégorie';

  const logoImg = document.getElementById('stock-atelier-categorie-logo-img');
  const logoBtn = document.getElementById('stock-atelier-categorie-logo-btn');
  const renommerBtn = document.getElementById('stock-atelier-categorie-renommer-btn');
  document.getElementById('stock-atelier-categorie-renommer-form').style.display = 'none';
  if(cat){
    logoBtn.style.display = 'inline-block';
    logoBtn.dataset.catId = cat.app_id;
    renommerBtn.style.display = 'inline-block';
    renommerBtn.dataset.catId = cat.app_id;
    if(cat.logo_base64){
      logoImg.src = cat.logo_base64;
      logoImg.style.display = 'block';
    } else {
      logoImg.style.display = 'none';
    }
  } else {
    // "Sans catégorie" ne peut pas être renommée ni avoir de logo (ce n'est pas une vraie catégorie)
    logoBtn.style.display = 'none';
    renommerBtn.style.display = 'none';
    logoImg.style.display = 'none';
  }

  document.getElementById('stock-atelier-search').value = '';
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-stock-atelier-categorie').classList.add('active');
  renderStockAtelierList();
}

document.getElementById('stock-atelier-categorie-renommer-btn').addEventListener('click', () => {
  const form = document.getElementById('stock-atelier-categorie-renommer-form');
  const ouvert = form.style.display === 'block';
  form.style.display = ouvert ? 'none' : 'block';
  if(!ouvert){
    document.getElementById('stock-atelier-categorie-renommer-nom').value = document.getElementById('stock-atelier-categorie-titre').textContent;
    document.getElementById('stock-atelier-categorie-renommer-nom').focus();
  }
});

document.getElementById('stock-atelier-categorie-renommer-valider').addEventListener('click', async () => {
  const catId = document.getElementById('stock-atelier-categorie-renommer-btn').dataset.catId;
  const nouveauNom = document.getElementById('stock-atelier-categorie-renommer-nom').value.trim();
  if(!nouveauNom){ showToast('Merci de saisir un nom', true); return; }
  try{
    const { error } = await sb.from('stock_atelier_categories').update({ nom: nouveauNom }).eq('app_id', catId);
    if(error) throw error;
    const cat = stockAtelierCategories.find(c => c.app_id === catId);
    if(cat) cat.nom = nouveauNom;
    document.getElementById('stock-atelier-categorie-titre').textContent = nouveauNom;
    document.getElementById('stock-atelier-categorie-renommer-form').style.display = 'none';
    peuplerSelectCategorieAtelier();
    showToast('Catégorie renommée');
  }catch(e){
    console.error('Erreur renommage catégorie :', e);
    showToast('Échec du renommage', true);
  }
});

document.getElementById('p-logo-waze-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if(!file) return;
  try{
    const dataUrl = await new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = reject;
      reader.readAsDataURL(file);
    });
    const logoCompresse = await recompressDataUrl(dataUrl, 120, 0.85);
    const { error } = await sb.from('agenda_config').update({ logo_waze: logoCompresse }).eq('id', 1);
    if(error) throw error;
    if(_agendaConfigCache) _agendaConfigCache.logoWaze = logoCompresse;
    document.getElementById('p-logo-waze-apercu').src = logoCompresse;
    document.getElementById('p-logo-waze-apercu').style.display = 'block';
    showToast('Logo Waze mis à jour');
  }catch(err){
    console.error('Erreur changement logo Waze :', err);
    showToast('Échec de l\'import du logo', true);
  }
});

document.getElementById('stock-atelier-categorie-logo-btn').addEventListener('click', () => {
  const logoInput = document.getElementById('stock-atelier-changer-logo-input');
  logoInput.dataset.catId = document.getElementById('stock-atelier-categorie-logo-btn').dataset.catId;
  logoInput.value = '';
  logoInput.click();
});

document.getElementById('stock-atelier-categorie-back').addEventListener('click', () => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-stock-atelier').classList.add('active');
  renderStockAtelierCategoriesGrid();
});

document.getElementById('stock-atelier-nouvelle-categorie-btn').addEventListener('click', () => {
  const form = document.getElementById('stock-atelier-nouvelle-categorie-form');
  form.style.display = form.style.display === 'none' ? 'block' : 'none';
  if(form.style.display === 'block') document.getElementById('stock-atelier-nouvelle-categorie-nom').focus();
});

document.getElementById('stock-atelier-nouvelle-categorie-valider').addEventListener('click', async () => {
  const nom = document.getElementById('stock-atelier-nouvelle-categorie-nom').value.trim();
  if(!nom){ showToast('Merci de saisir un nom', true); return; }
  const btn = document.getElementById('stock-atelier-nouvelle-categorie-valider');
  btn.disabled = true;
  try{
    const logoFile = document.getElementById('stock-atelier-nouvelle-categorie-logo').files[0];
    let logoCompresse = null;
    if(logoFile){
      const dataUrl = await new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(reader.result);
        reader.onerror = reject;
        reader.readAsDataURL(logoFile);
      });
      logoCompresse = await recompressDataUrl(dataUrl, 200, 0.85);
    }
    const app_id = 'stac_' + Date.now();
    const { error } = await sb.from('stock_atelier_categories').insert({ app_id, nom, logo_base64: logoCompresse });
    if(error) throw error;
    stockAtelierCategories.push({ app_id, nom, logo_base64: logoCompresse });
    document.getElementById('stock-atelier-nouvelle-categorie-nom').value = '';
    document.getElementById('stock-atelier-nouvelle-categorie-logo').value = '';
    document.getElementById('stock-atelier-nouvelle-categorie-form').style.display = 'none';
    renderStockAtelierCategoriesGrid();
    peuplerSelectCategorieAtelier();
    showToast('Catégorie créée');
  }catch(e){
    console.error('Erreur création catégorie :', e);
    showToast('Échec de la création', true);
  }
  btn.disabled = false;
});

function peuplerSelectCategorieAtelier(){
  const sel = document.getElementById('sae-categorie-boite');
  if(!sel) return;
  const valeurActuelle = sel.value;
  sel.innerHTML = '<option value="">Aucune catégorie</option>' + stockAtelierCategories.map(c => `<option value="${escapeHtml(c.app_id)}">${escapeHtml(c.nom)}</option>`).join('');
  if([...sel.options].some(o => o.value === valeurActuelle)) sel.value = valeurActuelle;
}

async function loadStockAtelier(){
  try{
    const { data, error } = await sb.from('stock_atelier').select('*').order('nom', { ascending: true });
    if(error) throw error;
    return data || [];
  }catch(e){
    console.error('Erreur chargement stock atelier :', e);
    showToast('Connexion au cloud impossible (stock atelier)', true);
    return [];
  }
}

const STOCK_ATELIER_TYPE_LABELS = {
  achetee: { label: 'Achetée', couleur: '#1a73c8' },
  reemploi: { label: 'Réemploi', couleur: '#8a5cf6' },
  consommable: { label: 'Consommable', couleur: '#888' },
  composant: { label: 'Composant', couleur: '#f5a623' }
};

function renderPieceRow(p, avecCategorie){
  const typeInfo = STOCK_ATELIER_TYPE_LABELS[p.type] || STOCK_ATELIER_TYPE_LABELS.achetee;
  const enAlerte = (p.quantite ?? 0) <= (p.seuil_alerte ?? 0);
  const cat = avecCategorie && p.categorie_id ? stockAtelierCategories.find(c => c.app_id === p.categorie_id) : null;
  return `
    <div class="list-item" style="cursor:pointer;${enAlerte ? 'border-color:#e05252;' : ''}" data-app-id="${escapeHtml(p.app_id)}">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
        <div style="min-width:0;flex:1;">
          <strong>${escapeHtml(p.nom||'')}</strong>${p.precision ? ' <span style="color:var(--text-muted);font-size:0.85rem;">— ' + escapeHtml(p.precision) + '</span>' : ''}${p.prix != null ? ' <span style="color:var(--orange);font-size:0.85rem;font-weight:600;">' + parseFloat(p.prix).toFixed(2) + ' €</span>' : ''}
          <div style="margin-top:0.3rem;">
            <span class="badge" style="background:${typeInfo.couleur}22;color:${typeInfo.couleur};border:1px solid ${typeInfo.couleur};font-size:0.7rem;">${typeInfo.label}</span>
            ${cat ? '<span class="badge" style="background:rgba(255,255,255,0.06);color:var(--text-muted);border:1px solid var(--border);font-size:0.7rem;margin-left:4px;">' + escapeHtml(cat.nom) + '</span>' : ''}
            ${avecCategorie && !p.categorie_id ? '<span class="badge" style="background:rgba(255,255,255,0.06);color:var(--text-muted);border:1px solid var(--border);font-size:0.7rem;margin-left:4px;">Sans catégorie</span>' : ''}
            ${enAlerte ? '<span class="badge" style="background:rgba(224,82,82,0.2);color:#e05252;border:1px solid #e05252;font-size:0.7rem;margin-left:4px;">Stock faible</span>' : ''}
          </div>
        </div>
        <div style="display:flex;align-items:center;gap:0.5rem;flex-shrink:0;" class="stock-atelier-qte-controls" data-app-id="${escapeHtml(p.app_id)}">
          <button type="button" class="sa-qte-btn" data-delta="-1" data-app-id="${escapeHtml(p.app_id)}" style="width:32px;height:32px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:1.1rem;cursor:pointer;">−</button>
          <span style="min-width:24px;text-align:center;font-weight:700;${enAlerte?'color:#e05252;':''}">${p.quantite ?? 0}</span>
          <button type="button" class="sa-qte-btn" data-delta="1" data-app-id="${escapeHtml(p.app_id)}" style="width:32px;height:32px;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:1.1rem;cursor:pointer;">+</button>
        </div>
      </div>
    </div>`;
}

function attacherListenersPieces(container, retourVue){
  container.querySelectorAll('.list-item').forEach(el => {
    el.addEventListener('click', (e) => {
      if(e.target.closest('.stock-atelier-qte-controls')) return;
      stockAtelierEditReturnView = retourVue;
      openStockAtelierEdit(el.dataset.appId);
    });
  });
  container.querySelectorAll('.sa-qte-btn').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      e.stopPropagation();
      const appId = btn.dataset.appId;
      const delta = parseInt(btn.dataset.delta, 10);
      await ajusterQuantiteAtelier(appId, delta);
    });
  });
}

function renderStockAtelierRechercheGlobale(){
  const q = document.getElementById('stock-atelier-recherche-globale').value.trim().toLowerCase();
  const grid = document.getElementById('stock-atelier-categories-grid');
  const resultatsEl = document.getElementById('stock-atelier-resultats-globaux');

  if(!q){
    resultatsEl.style.display = 'none';
    grid.style.display = 'grid';
    return;
  }
  grid.style.display = 'none';
  resultatsEl.style.display = 'block';

  const matches = stockAtelier.filter(p => (p.nom||'').toLowerCase().includes(q) || (p.precision||'').toLowerCase().includes(q));
  if(!matches.length){
    resultatsEl.innerHTML = '<div class="empty">Aucune pièce ne correspond à cette recherche.</div>';
    return;
  }
  resultatsEl.innerHTML = matches.map(p => renderPieceRow(p, true)).join('');
  attacherListenersPieces(resultatsEl, 'view-stock-atelier');
}

document.getElementById('stock-atelier-recherche-globale').addEventListener('input', renderStockAtelierRechercheGlobale);

function renderStockAtelierList(){
  const container = document.getElementById('stock-atelier-list');
  const emptyEl = document.getElementById('stock-atelier-empty-msg');
  const q = (document.getElementById('stock-atelier-search').value || '').trim().toLowerCase();

  const piecesCategorie = stockAtelier.filter(p => (p.categorie_id || null) === currentStockAtelierCategorieId);
  const filtres = piecesCategorie.filter(p => {
    if(!q) return true;
    return (p.nom||'').toLowerCase().includes(q) || (p.precision||'').toLowerCase().includes(q);
  });

  if(!piecesCategorie.length){
    container.innerHTML = '';
    emptyEl.style.display = 'block';
    return;
  }
  emptyEl.style.display = 'none';

  if(!filtres.length){
    container.innerHTML = '<div class="empty">Aucun résultat pour cette recherche.</div>';
    return;
  }

  container.innerHTML = filtres.map(p => renderPieceRow(p, false)).join('');
  attacherListenersPieces(container, 'view-stock-atelier-categorie');
}

async function ajusterQuantiteAtelier(appId, delta){
  const item = stockAtelier.find(p => p.app_id === appId);
  if(!item) return;
  const nouvelleQte = Math.max(0, (item.quantite ?? 0) + delta);
  item.quantite = nouvelleQte;
  renderStockAtelierList();
  try{
    const { error } = await sb.from('stock_atelier').update({ quantite: nouvelleQte }).eq('app_id', appId);
    if(error) throw error;
  }catch(e){
    console.error('Erreur mise à jour quantité atelier :', e);
    showToast('Échec de la mise à jour', true);
  }
}

document.getElementById('stock-atelier-search').addEventListener('input', renderStockAtelierList);

// --- Édition d'une pièce du stock atelier ---
let editingStockAtelierAppId = null;
let stockAtelierEditReturnView = 'view-stock-atelier';

document.getElementById('sae-nature').addEventListener('change', (e) => {
  const estComposant = e.target.value === 'composant';
  document.getElementById('sae-piece-fields').style.display = estComposant ? 'none' : 'block';
  document.getElementById('sae-composant-fields').style.display = estComposant ? 'block' : 'none';
});

function openStockAtelierEdit(appId, categorieIdPreremplie){
  editingStockAtelierAppId = appId;
  const item = appId ? stockAtelier.find(p => p.app_id === appId) : null;

  document.getElementById('stock-atelier-edit-title').textContent = item ? 'Modifier la pièce' : 'Ajouter une pièce';
  document.getElementById('sae-nom').value = item ? (item.nom || '') : '';
  document.getElementById('sae-quantite').value = item ? (item.quantite ?? 1) : 1;
  document.getElementById('sae-seuil').value = item ? (item.seuil_alerte ?? 2) : 2;
  document.getElementById('sae-prix').value = item && item.prix != null ? item.prix : '';

  peuplerSelectCategorieAtelier();
  document.getElementById('sae-categorie-boite').value = item ? (item.categorie_id || '') : (categorieIdPreremplie || '');

  const estComposant = item ? item.type === 'composant' : false;
  document.getElementById('sae-nature').value = estComposant ? 'composant' : 'piece';
  document.getElementById('sae-piece-fields').style.display = estComposant ? 'none' : 'block';
  document.getElementById('sae-composant-fields').style.display = estComposant ? 'block' : 'none';

  if(estComposant){
    // La précision d'un composant est stockée au format "valeur / tension"
    const [valeur, tension] = (item.precision || '').split(' / ');
    document.getElementById('sae-valeur').value = valeur || '';
    document.getElementById('sae-tension').value = tension || '';
    document.getElementById('sae-type').value = 'achetee';
    document.getElementById('sae-precision').value = '';
  } else {
    document.getElementById('sae-type').value = item ? (item.type || 'achetee') : 'achetee';
    document.getElementById('sae-precision').value = item ? (item.precision || '') : '';
    document.getElementById('sae-valeur').value = '';
    document.getElementById('sae-tension').value = '';
  }

  document.getElementById('stock-atelier-delete-btn').style.display = item ? 'block' : 'none';
  document.getElementById('stock-atelier-transfer-btn').style.display = item ? 'block' : 'none';

  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-stock-atelier-edit').classList.add('active');
}

document.getElementById('stock-atelier-new-btn').addEventListener('click', () => {
  stockAtelierEditReturnView = 'view-stock-atelier';
  openStockAtelierEdit(null, null);
});
document.getElementById('stock-atelier-categorie-new-btn').addEventListener('click', () => {
  stockAtelierEditReturnView = 'view-stock-atelier-categorie';
  openStockAtelierEdit(null, currentStockAtelierCategorieId);
});

document.getElementById('stock-atelier-edit-back').addEventListener('click', () => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(stockAtelierEditReturnView).classList.add('active');
});

document.getElementById('stock-atelier-save-btn').addEventListener('click', async () => {
  const nom = document.getElementById('sae-nom').value.trim();
  if(!nom){ showToast('Merci de renseigner un nom', true); return; }

  const estComposant = document.getElementById('sae-nature').value === 'composant';
  const type = estComposant ? 'composant' : document.getElementById('sae-type').value;
  const precision = estComposant
    ? [document.getElementById('sae-valeur').value.trim(), document.getElementById('sae-tension').value.trim()].filter(Boolean).join(' / ')
    : document.getElementById('sae-precision').value.trim();

  const row = {
    nom,
    precision: precision || null,
    type,
    categorie_id: document.getElementById('sae-categorie-boite').value || null,
    quantite: parseInt(document.getElementById('sae-quantite').value, 10) || 0,
    seuil_alerte: parseInt(document.getElementById('sae-seuil').value, 10) || 0,
    prix: document.getElementById('sae-prix').value !== '' ? parseFloat(document.getElementById('sae-prix').value) : null
  };

  const btn = document.getElementById('stock-atelier-save-btn');
  btn.disabled = true;
  btn.textContent = 'Enregistrement…';

  try{
    if(editingStockAtelierAppId){
      const { error } = await sb.from('stock_atelier').update(row).eq('app_id', editingStockAtelierAppId);
      if(error) throw error;
    } else {
      row.app_id = 'sta_' + Date.now();
      const { error } = await sb.from('stock_atelier').insert(row);
      if(error) throw error;
    }
    showToast('Enregistré');
    stockAtelier = await loadStockAtelier();
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    if(stockAtelierEditReturnView === 'view-stock-atelier-categorie'){
      currentStockAtelierCategorieId = row.categorie_id || null;
      document.getElementById('view-stock-atelier-categorie').classList.add('active');
      renderStockAtelierList();
    } else {
      document.getElementById('view-stock-atelier').classList.add('active');
      renderStockAtelierCategoriesGrid();
    }
  }catch(e){
    console.error('Erreur enregistrement stock atelier :', e);
    showToast('Échec de l\'enregistrement', true);
  }
  btn.disabled = false;
  btn.textContent = 'Enregistrer';
});

document.getElementById('stock-atelier-delete-btn').addEventListener('click', async () => {
  if(!editingStockAtelierAppId) return;
  if(!confirm('Supprimer définitivement cette pièce du stock atelier ?')) return;
  try{
    const { error } = await sb.from('stock_atelier').delete().eq('app_id', editingStockAtelierAppId);
    if(error) throw error;
    showToast('Pièce supprimée');
    stockAtelier = await loadStockAtelier();
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-stock-atelier-categorie').classList.add('active');
    renderStockAtelierList();
  }catch(e){
    console.error('Erreur suppression stock atelier :', e);
    showToast('Échec de la suppression', true);
  }
});

function isMobileViewport(){
  return window.matchMedia('(max-width: 768px)').matches;
}

async function renderStock(){
  document.getElementById('stock-embarque-list').innerHTML = '<div class="empty">Chargement…</div>';
  document.getElementById('stock-pieces-list').innerHTML = '<div class="empty">Chargement…</div>';

  stockEmbarque = await loadStockEmbarque();
  stockPieces = await loadStockPieces();

  renderStockEmbarqueList();
  renderStockPiecesList();

  document.getElementById('stock-menu-embarque-count').textContent = stockEmbarque.length + ' pièce' + (stockEmbarque.length > 1 ? 's' : '');
  document.getElementById('stock-menu-pieces-count').textContent = stockPieces.length + ' pièce' + (stockPieces.length > 1 ? 's' : '');

  // Stock atelier : réservé à l'écran large, on ne charge même pas les données sur mobile
  const atelierBtn = document.getElementById('stock-menu-atelier-btn');
  if(isMobileViewport()){
    atelierBtn.style.display = 'none';
  } else {
    atelierBtn.style.display = 'flex';
    document.getElementById('stock-atelier-categories-grid').innerHTML = '<div class="empty">Chargement…</div>';
    [stockAtelier, stockAtelierCategories] = await Promise.all([loadStockAtelier(), loadStockAtelierCategories()]);
    renderStockAtelierCategoriesGrid();
    peuplerSelectCategorieAtelier();
    const nbAlerte = stockAtelier.filter(p => (p.quantite ?? 0) <= (p.seuil_alerte ?? 0)).length;
    document.getElementById('stock-menu-atelier-count').textContent = stockAtelier.length + ' pièce' + (stockAtelier.length > 1 ? 's' : '') + (nbAlerte ? ` · ${nbAlerte}` : '');
  }
}

function goToStockSubview(viewId){
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(viewId).classList.add('active');
}

document.getElementById('stock-menu-embarque-btn').addEventListener('click', () => goToStockSubview('view-stock-embarque'));
document.getElementById('stock-menu-pieces-btn').addEventListener('click', () => goToStockSubview('view-stock-pieces'));
document.getElementById('stock-menu-atelier-btn').addEventListener('click', () => goToStockSubview('view-stock-atelier'));
document.getElementById('stock-atelier-back').addEventListener('click', backToStockMenu);

function backToStockMenu(){
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-stock').classList.add('active');
  document.querySelector('.tab-btn[data-view="stock"]').classList.add('active');
  renderStock();
}
document.getElementById('stock-embarque-back').addEventListener('click', backToStockMenu);
document.getElementById('stock-pieces-back').addEventListener('click', backToStockMenu);

// Liste de stock (véhicule / pièces commandées) : colonnes alignées, quantité en couleur, recherche et filtres
const _stockFiltres = { embarque: { q: '', f: 'tout' }, pieces: { q: '', f: 'tout' } };
function stockPrixAff(v){
  const n = parseFloat(v);
  if(!(n > 0)) return '';
  return (Math.round(n) === n ? String(n) : n.toFixed(2)) + ' €';
}
function renderStockPlate(type, arr, listEl, emptyEl){
  const st = _stockFiltres[type];
  if(!arr.length){
    listEl.innerHTML = '';
    const old = document.getElementById('stock-' + type + '-tools'); if(old) old.style.display = 'none';
    emptyEl.style.display = 'block';
    return;
  }
  emptyEl.style.display = 'none';
  let tools = document.getElementById('stock-' + type + '-tools');
  if(!tools){
    tools = document.createElement('div');
    tools.id = 'stock-' + type + '-tools';
    tools.style.cssText = 'margin-bottom:0.8rem;';
    tools.innerHTML = '<input type="text" class="stock-q" placeholder="Rechercher une pièce ou une référence" autocomplete="off" style="width:100%;padding:0.6rem 0.8rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);box-sizing:border-box;margin-bottom:0.6rem;"><div class="v2-chips stock-chips" style="margin-bottom:0;"></div>';
    listEl.parentNode.insertBefore(tools, listEl);
    tools.querySelector('.stock-q').addEventListener('input', e => { st.q = e.target.value; renderStockPlate(type, type === 'embarque' ? stockEmbarque : stockPieces, listEl, emptyEl); });
    tools.querySelector('.stock-chips').addEventListener('click', e => {
      const b = e.target.closest('[data-f]'); if(!b) return;
      st.f = b.dataset.f; renderStockPlate(type, type === 'embarque' ? stockEmbarque : stockPieces, listEl, emptyEl);
    });
  }
  tools.style.display = '';
  const qte = p => (p.quantite ?? 1);
  const nBas = arr.filter(p => qte(p) === 1).length;
  const nRup = arr.filter(p => qte(p) <= 0).length;
  tools.querySelector('.stock-chips').innerHTML =
    `<button type="button" class="v2-chip${st.f==='tout'?' on':''}" data-f="tout">Tout (${arr.length})</button>` +
    `<button type="button" class="v2-chip${st.f==='bas'?' on':''}" data-f="bas">Dernière pièce (${nBas})</button>` +
    `<button type="button" class="v2-chip${st.f==='rupture'?' on':''}" data-f="rupture">Rupture (${nRup})</button>`;
  const q = st.q.trim().toLowerCase();
  const liste = arr.filter(p => {
    if(st.f === 'bas' && qte(p) !== 1) return false;
    if(st.f === 'rupture' && qte(p) > 0) return false;
    if(!q) return true;
    return (p.nom||'').toLowerCase().includes(q) || (p.ref||'').toLowerCase().includes(q);
  });
  if(!liste.length){ listEl.innerHTML = '<div class="empty">Aucune pièce ne correspond.</div>'; return; }
  const col = 'display:grid;grid-template-columns:minmax(0,1fr) 56px 84px;gap:0.6rem;align-items:center;';
  listEl.innerHTML =
    `<div style="${col}padding:0 1rem 0.3rem 1.2rem;font-size:0.75rem;color:var(--text-muted);text-transform:uppercase;letter-spacing:0.04em;"><span>Pièce</span><span style="text-align:center;">Qté</span><span style="text-align:right;">Prix</span></div>` +
    liste.map(p => {
      const n = qte(p);
      const cls = n <= 0 ? 'red' : (n === 1 ? 'orange' : 'green');
      return `
      <div class="list-item stock-row" data-stock-id="${escapeHtml(p.app_id)}" data-stock-type="${type}" style="cursor:pointer;${col}">
        <div style="min-width:0;">
          <strong style="display:block;">${escapeHtml(p.nom || '')}</strong>
          ${p.ref ? `<div style="color:var(--text-muted);font-size:0.8rem;margin-top:0.15rem;">Réf. ${escapeHtml(String(p.ref).replace(/^#/, ''))}</div>` : ''}
        </div>
        <div style="text-align:center;"><span class="badge ${cls}">${n <= 0 ? '0' : n}</span></div>
        <div style="text-align:right;font-weight:700;">${stockPrixAff(p.prix_vente)}</div>
      </div>`;
    }).join('');
  listEl.querySelectorAll('[data-stock-id]').forEach(card => {
    card.addEventListener('click', () => openStockEdit(type, card.dataset.stockId));
  });
}

function renderStockEmbarqueList(){
  renderStockPlate('embarque', stockEmbarque, document.getElementById('stock-embarque-list'), document.getElementById('stock-embarque-empty-msg'));
}

function renderStockPiecesList(){
  renderStockPlate('pieces', stockPieces, document.getElementById('stock-pieces-list'), document.getElementById('stock-pieces-empty-msg'));
}

const GARANTIE_PRESETS = [
  { label: 'Défaut (3 mois)', value: '3 mois' },
  { label: 'Miele / BSH (6 mois)', value: '6 mois' },
  { label: 'Extra (2 ans)', value: '2 ans' },
  { label: 'Autre…', value: 'autre' }
];
function isGarantiePreset(value){
  return GARANTIE_PRESETS.some(p => p.value === value && p.value !== 'autre');
}

function openStockEdit(type, appId){
  editingStockType = type;
  editingStockAppId = appId || null;
  editingStockReturnView = type === 'embarque' ? 'view-stock-embarque' : 'view-stock-pieces';

  const statutField = document.getElementById('stock-edit-statut-field');
  const deleteBtn = document.getElementById('stock-edit-delete-btn');
  statutField.style.display = (type === 'embarque') ? 'block' : 'none';

  if(appId){
    const source = type === 'embarque' ? stockEmbarque : stockPieces;
    const item = source.find(p => p.app_id === appId);
    document.getElementById('stock-edit-title').textContent = 'Modifier la pièce';
    document.getElementById('stock-edit-nom').value = item.nom || '';
    document.getElementById('stock-edit-ref').value = item.ref || '';
    document.getElementById('stock-edit-quantite').value = item.quantite ?? 1;
    document.getElementById('stock-edit-prix').value = item.prix_vente || '';
    const garantieVal = item.garantie || '3 mois';
    if(isGarantiePreset(garantieVal)){
      document.getElementById('stock-edit-garantie').value = garantieVal;
      document.getElementById('stock-edit-garantie-autre').style.display = 'none';
      document.getElementById('stock-edit-garantie-autre').value = '';
    } else {
      document.getElementById('stock-edit-garantie').value = 'autre';
      document.getElementById('stock-edit-garantie-autre').style.display = 'block';
      document.getElementById('stock-edit-garantie-autre').value = garantieVal;
    }
    if(type === 'embarque') document.getElementById('stock-edit-statut').value = item.statut || 'en_stock';
    deleteBtn.style.display = 'block';
    const trBtn = document.getElementById('stock-edit-transfer-btn');
    trBtn.style.display = 'block';
    trBtn.textContent = 'Déplacer vers un autre stock';
  } else {
    document.getElementById('stock-edit-transfer-btn').style.display = 'none';
    document.getElementById('stock-edit-title').textContent = type === 'embarque' ? 'Ajouter au stock véhicule' : 'Ajouter au stock pièces';
    document.getElementById('stock-edit-nom').value = '';
    document.getElementById('stock-edit-ref').value = '';
    document.getElementById('stock-edit-quantite').value = 1;
    document.getElementById('stock-edit-prix').value = '';
    document.getElementById('stock-edit-garantie').value = '3 mois';
    document.getElementById('stock-edit-garantie-autre').style.display = 'none';
    document.getElementById('stock-edit-garantie-autre').value = '';
    document.getElementById('stock-edit-statut').value = 'en_stock';
    deleteBtn.style.display = 'none';
  }

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-stock-edit').classList.add('active');
}

document.getElementById('stock-embarque-new-btn').addEventListener('click', () => openStockEdit('embarque', null));
document.getElementById('stock-pieces-new-btn').addEventListener('click', () => openStockEdit('pieces', null));

document.getElementById('stock-edit-garantie').addEventListener('change', (e) => {
  document.getElementById('stock-edit-garantie-autre').style.display = e.target.value === 'autre' ? 'block' : 'none';
});

document.getElementById('stock-edit-back').addEventListener('click', () => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById(editingStockReturnView).classList.add('active');
});

document.getElementById('stock-edit-save-btn').addEventListener('click', async () => {
  const nom = document.getElementById('stock-edit-nom').value.trim();
  if(!nom){ showToast('Le nom de la pièce est requis', true); return; }

  const garantieSelect = document.getElementById('stock-edit-garantie').value;
  const garantieFinale = garantieSelect === 'autre'
    ? (document.getElementById('stock-edit-garantie-autre').value.trim() || '3 mois')
    : garantieSelect;

  const table = editingStockType === 'embarque' ? 'stock_embarque' : 'stock_pieces';
  const row = {
    nom: nom,
    ref: document.getElementById('stock-edit-ref').value.trim(),
    quantite: parseInt(document.getElementById('stock-edit-quantite').value) || 0,
    prix_vente: document.getElementById('stock-edit-prix').value,
    garantie: garantieFinale
  };
  if(editingStockType === 'embarque'){
    row.statut = document.getElementById('stock-edit-statut').value;
  }
  if(!editingStockAppId){
    row.app_id = 'stk_' + Date.now();
  }

  const btn = document.getElementById('stock-edit-save-btn');
  btn.disabled = true;
  btn.textContent = 'Enregistrement…';

  try{
    const { error } = editingStockAppId
      ? await sb.from(table).update(row).eq('app_id', editingStockAppId)
      : await sb.from(table).insert(row);
    if(error) throw error;
    showToast('Pièce enregistrée');
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(editingStockReturnView).classList.add('active');
    renderStock();
  }catch(e){
    console.error('Erreur enregistrement stock :', e);
    showToast('Échec de l\'enregistrement', true);
  }
  btn.disabled = false;
  btn.textContent = 'Enregistrer';
});

// Déplace une pièce d'un stock à un autre (embarqué / pièces commandées / atelier) en cas d'erreur ou de changement d'usage
const STOCK_LABELS_DEPLACEMENT = { embarque: 'Stock véhicule', pieces: 'Stock pièces commandées', atelier: 'Stock atelier' };
const STOCK_TABLES_DEPLACEMENT = { embarque: 'stock_embarque', pieces: 'stock_pieces', atelier: 'stock_atelier' };

function ouvrirDeplacementStock(src){
  if(src.qte < 1){ showToast('Quantité à 0 : rien à déplacer', true); return; }
  const cibles = Object.keys(STOCK_LABELS_DEPLACEMENT).filter(k => k !== src.table);
  const inp = 'width:100%;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.95rem;box-sizing:border-box;margin-bottom:0.6rem;';
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:1rem;';
  ov.innerHTML = `<div style="background:var(--card-bg);border:1px solid var(--border);border-radius:12px;padding:1.2rem;max-width:420px;width:100%;">
    <h3 style="margin:0 0 0.4rem;">Déplacer « ${escapeHtml(src.nom)} »</h3>
    <label>Vers quel stock ?</label>
    <select id="dpl-cible" style="${inp}">${cibles.map(k => `<option value="${k}">${STOCK_LABELS_DEPLACEMENT[k]}</option>`).join('')}</select>
    <div id="dpl-atelier" style="display:none;">
      <label>Catégorie (boîte)</label>
      <select id="dpl-cat" style="${inp}"><option value="">Aucune catégorie</option>${stockAtelierCategories.map(c => `<option value="${escapeHtml(c.app_id)}">${escapeHtml(c.nom)}</option>`).join('')}</select>
      <label>Type</label>
      <select id="dpl-type" style="${inp}"><option value="achetee">Pièce achetée en avance</option><option value="reemploi">Pièce de réemploi</option><option value="consommable">Consommable</option></select>
    </div>
    <label>Quantité à déplacer (max ${src.qte})</label>
    <input id="dpl-qte" type="number" min="1" max="${src.qte}" step="1" value="${src.qte}" style="${inp}">
    <div style="display:flex;gap:0.5rem;justify-content:flex-end;"><button class="btn btn-outline" id="dpl-cancel">Annuler</button><button class="btn btn-primary" id="dpl-ok">Déplacer</button></div>
  </div>`;
  document.body.appendChild(ov);
  const majAtelier = () => { ov.querySelector('#dpl-atelier').style.display = ov.querySelector('#dpl-cible').value === 'atelier' ? 'block' : 'none'; };
  ov.querySelector('#dpl-cible').addEventListener('change', majAtelier); majAtelier();
  ov.querySelector('#dpl-cancel').onclick = () => ov.remove();
  ov.querySelector('#dpl-ok').onclick = async () => {
    const cible = ov.querySelector('#dpl-cible').value;
    const qte = Math.min(src.qte, Math.max(1, parseInt(ov.querySelector('#dpl-qte').value, 10) || 0));
    const prixNum = parseFloat(src.prix);
    let row;
    if(cible === 'atelier'){
      row = { app_id: 'sta_' + Date.now(), nom: src.nom, precision: src.ref || null, type: ov.querySelector('#dpl-type').value,
        categorie_id: ov.querySelector('#dpl-cat').value || null, quantite: qte, seuil_alerte: 2, prix: isNaN(prixNum) ? null : prixNum };
    } else {
      row = { app_id: 'stk_' + Date.now(), nom: src.nom, ref: src.ref || '', quantite: qte, prix_vente: isNaN(prixNum) ? '' : String(prixNum), garantie: src.garantie || '3 mois' };
      if(cible === 'embarque') row.statut = 'en_stock';
    }
    const btn = ov.querySelector('#dpl-ok'); btn.disabled = true; btn.textContent = 'Déplacement…';
    try{
      const { error: errIns } = await sb.from(STOCK_TABLES_DEPLACEMENT[cible]).insert(row);
      if(errIns) throw errIns;
      const tableSrc = STOCK_TABLES_DEPLACEMENT[src.table];
      if(qte >= src.qte){
        const { error } = await sb.from(tableSrc).delete().eq('app_id', src.appId);
        if(error) throw error;
      } else {
        const maj = { quantite: src.qte - qte };
        if(src.table === 'embarque') maj.statut = 'en_stock';
        const { error } = await sb.from(tableSrc).update(maj).eq('app_id', src.appId);
        if(error) throw error;
      }
      ov.remove();
      showToast(`Pièce déplacée vers : ${STOCK_LABELS_DEPLACEMENT[cible]}`);
      stockAtelier = await loadStockAtelier();
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      if(src.table === 'atelier'){
        document.getElementById('view-stock-atelier').classList.add('active');
        renderStockAtelierCategoriesGrid();
      } else {
        document.getElementById(editingStockReturnView).classList.add('active');
      }
      renderStock();
    }catch(e){
      console.error('Erreur déplacement stock :', e);
      showToast('Échec du déplacement', true);
      btn.disabled = false; btn.textContent = 'Déplacer';
    }
  };
}

document.getElementById('stock-edit-transfer-btn').addEventListener('click', () => {
  if(!editingStockAppId) return;
  const garantieSelect = document.getElementById('stock-edit-garantie').value;
  ouvrirDeplacementStock({
    table: editingStockType, appId: editingStockAppId,
    nom: document.getElementById('stock-edit-nom').value.trim(),
    ref: document.getElementById('stock-edit-ref').value.trim(),
    prix: document.getElementById('stock-edit-prix').value,
    qte: parseInt(document.getElementById('stock-edit-quantite').value, 10) || 0,
    garantie: garantieSelect === 'autre' ? (document.getElementById('stock-edit-garantie-autre').value.trim() || '3 mois') : garantieSelect
  });
});

document.getElementById('stock-atelier-transfer-btn').addEventListener('click', () => {
  if(!editingStockAtelierAppId) return;
  const estComposant = document.getElementById('sae-nature').value === 'composant';
  const ref = estComposant
    ? [document.getElementById('sae-valeur').value.trim(), document.getElementById('sae-tension').value.trim()].filter(Boolean).join(' / ')
    : document.getElementById('sae-precision').value.trim();
  ouvrirDeplacementStock({
    table: 'atelier', appId: editingStockAtelierAppId,
    nom: document.getElementById('sae-nom').value.trim(), ref,
    prix: document.getElementById('sae-prix').value,
    qte: parseInt(document.getElementById('sae-quantite').value, 10) || 0,
    garantie: '3 mois'
  });
});

document.getElementById('stock-edit-delete-btn').addEventListener('click', async () => {
  if(!editingStockAppId) return;
  if(!confirm('Supprimer cette pièce du stock ?')) return;
  const table = editingStockType === 'embarque' ? 'stock_embarque' : 'stock_pieces';
  try{
    const { error } = await sb.from(table).delete().eq('app_id', editingStockAppId);
    if(error) throw error;
    showToast('Pièce supprimée');
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById(editingStockReturnView).classList.add('active');
    renderStock();
  }catch(e){
    console.error('Erreur suppression stock :', e);
    showToast('Échec de la suppression', true);
  }
});

// ---------- Sélecteur "Pose pièce stock" depuis le formulaire CR ----------
let selectedStockPieces = []; // [{ type:'embarque'|'pieces', app_id, nom, ref, prix_vente }, ...]

let stockPickerFilter = 'all';

function renderStockPickerList(filterText){
  const listEl = document.getElementById('stock-picker-list');
  const search = (filterText || '').toLowerCase().trim();

  const embarqueDispo = stockEmbarque.filter(p => p.statut === 'en_stock' && (p.quantite ?? 1) > 0);
  const piecesDispo = stockPieces.filter(p => (p.quantite ?? 1) > 0);
  let allItems = [
    ...embarqueDispo.map(p => ({ ...p, _type: 'embarque' })),
    ...piecesDispo.map(p => ({ ...p, _type: 'pieces' }))
  ];

  if(stockPickerFilter !== 'all'){
    allItems = allItems.filter(p => p._type === stockPickerFilter);
  }

  allItems = allItems.filter(p => {
    if(!search) return true;
    return (p.nom || '').toLowerCase().includes(search) || (p.ref || '').toLowerCase().includes(search);
  });

  if(!allItems.length){
    listEl.innerHTML = '<div class="empty" style="padding:1rem 0;">Aucune pièce trouvée.</div>';
    return;
  }

  listEl.innerHTML = allItems.map(p => {
    const badge = p._type === 'embarque'
      ? '<span class="badge orange" style="font-size:0.7rem;">Stock véhicule</span>'
      : '<span class="badge green" style="font-size:0.7rem;">Pièce commandée</span>';
    return `
      <div class="list-item" data-pick-id="${escapeHtml(p.app_id)}" data-pick-type="${p._type}" style="cursor:pointer;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;">
          <strong>${escapeHtml(p.nom || '')}</strong>
          ${badge}
        </div>
        <div style="color:#778;font-size:0.85rem;margin-top:0.2rem;">
          ${escapeHtml(p.ref || '')} — ${p.prix_vente ? parseFloat(p.prix_vente).toFixed(2) + ' €' : ''}
        </div>
      </div>`;
  }).join('');

  listEl.querySelectorAll('[data-pick-id]').forEach(card => {
    card.addEventListener('click', () => {
      const type = card.dataset.pickType;
      const appId = card.dataset.pickId;
      const source = type === 'embarque' ? stockEmbarque : stockPieces;
      const item = source.find(p => p.app_id === appId);
      if(!item) return;
      // Empêche d'ajouter deux fois la même pièce
      if(selectedStockPieces.some(p => p.app_id === item.app_id)){
        showToast('Cette pièce est déjà ajoutée', true);
        return;
      }
      selectedStockPieces.push({ type, app_id: item.app_id, nom: item.nom, ref: item.ref, prix_vente: item.prix_vente, garantie: item.garantie || '3 mois' });
      renderStockPiecesSelectedList();
      recalcPieceCoutFromStock();
      showToast(`${item.nom} ajouté(e) — continuez ou fermez la fenêtre`);
      renderStockPickerList(document.getElementById('stock-picker-search').value);
    });
  });
}

function recalcPieceCoutFromStock(){
  const total = selectedStockPieces.reduce((sum, p) => sum + (parseFloat(p.prix_vente) || 0), 0);
  document.getElementById('f-piece-cout').value = total.toFixed(2);
  document.getElementById('f-cout-pieces').value = total.toFixed(2);
  recalcTotal();
}

function renderStockPiecesSelectedList(){
  const wrap = document.getElementById('stock-pieces-selected-list');
  if(!selectedStockPieces.length){
    wrap.innerHTML = '';
    return;
  }
  wrap.innerHTML = selectedStockPieces.map((p, idx) => `
    <div style="display:flex;justify-content:space-between;align-items:center;background:rgba(255,255,255,0.04);border-radius:10px;padding:0.8rem;margin-bottom:0.6rem;">
      <div>
        <strong>${escapeHtml(p.nom || '')}</strong>
        <div style="color:#778;font-size:0.85rem;">${escapeHtml(p.ref || '')}${p.prix_vente ? ' — ' + parseFloat(p.prix_vente).toFixed(2) + ' €' : ''}</div>
      </div>
      <button type="button" class="btn btn-outline stock-piece-remove-item" data-idx="${idx}" style="padding:0.35rem 0.7rem;font-size:0.82rem;">✕ Retirer</button>
    </div>`).join('');

  wrap.querySelectorAll('.stock-piece-remove-item').forEach(btn => {
    btn.addEventListener('click', () => {
      selectedStockPieces.splice(parseInt(btn.dataset.idx), 1);
      renderStockPiecesSelectedList();
      recalcPieceCoutFromStock();
    });
  });
}

document.getElementById('open-stock-picker-btn').addEventListener('click', async () => {
  // Recharge les stocks à chaque ouverture pour avoir les données à jour
  stockEmbarque = await loadStockEmbarque();
  stockPieces = await loadStockPieces();
  document.getElementById('stock-picker-search').value = '';
  stockPickerFilter = 'all';
  document.querySelectorAll('.stock-picker-filter-btn').forEach(btn => {
    const isActive = btn.dataset.filter === 'all';
    btn.classList.toggle('active', isActive);
    btn.style.background = isActive ? '#1a73c8' : 'transparent';
    btn.style.color = isActive ? '#fff' : '#9fb0c3';
  });
  renderStockPickerList('');
  document.getElementById('stock-picker-overlay').style.display = 'flex';
});

document.querySelectorAll('.stock-picker-filter-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    stockPickerFilter = btn.dataset.filter;
    document.querySelectorAll('.stock-picker-filter-btn').forEach(b => {
      const isActive = b === btn;
      b.classList.toggle('active', isActive);
      b.style.background = isActive ? '#1a73c8' : 'transparent';
      b.style.color = isActive ? '#fff' : '#9fb0c3';
    });
    renderStockPickerList(document.getElementById('stock-picker-search').value);
  });
});

document.getElementById('stock-picker-close').addEventListener('click', () => {
  document.getElementById('stock-picker-overlay').style.display = 'none';
});

document.getElementById('stock-picker-search').addEventListener('input', (e) => {
  renderStockPickerList(e.target.value);
});

// ---------- Dépôt (bons de dépôt d'appareils) ----------
const DEPOT_TABLE = 'depots';
const MAX_DEPOT_PHOTOS = 3;
let depots = [];
let currentDepot = null;
let editingDepotAppId = null;
let depotPhotos = [];

// Colonnes lourdes (photos en base64, signatures) : exclues de la liste, chargées à l'ouverture d'un dépôt
const DEPOT_COLONNES_LOURDES = ['photos', 'signature_recuperation', 'signature_abandon', 'signature_depot'];
let _depotColonnesLegeres = null;

async function depotColonnesLegeres(){
  if(_depotColonnesLegeres) return _depotColonnesLegeres;
  try{
    // Un seul enregistrement pour découvrir les colonnes existantes (évite d'en deviner une qui n'existe pas)
    const { data, error } = await sb.from(DEPOT_TABLE).select('*').limit(1);
    if(error) throw error;
    if(data && data.length){
      window._depotColsAll = Object.keys(data[0]);
      const cols = Object.keys(data[0]).filter(c => !DEPOT_COLONNES_LOURDES.includes(c));
      if(cols.length) _depotColonnesLegeres = cols.join(',');
    }
  }catch(e){ console.error('Détection colonnes dépôts :', e); }
  return _depotColonnesLegeres;
}

// Charge photos + signatures d'un dépôt précis (une seule fois), avant affichage/édition
async function ensureDepotComplet(d){
  if(!d || d._complet) return d;
  try{
    // Ne demande que les colonnes lourdes qui existent vraiment (signature_depot absente tant que le SQL n'est pas lancé)
    const existantes = Array.isArray(window._depotColsAll) ? DEPOT_COLONNES_LOURDES.filter(c => window._depotColsAll.indexOf(c) !== -1) : DEPOT_COLONNES_LOURDES.filter(c => c !== 'signature_depot');
    const { data, error } = await sb.from(DEPOT_TABLE).select(existantes.join(',')).eq('app_id', d.app_id).single();
    if(error) throw error;
    Object.assign(d, data);
    d._complet = true;
  }catch(e){
    console.error('Erreur chargement photos/signatures dépôt :', e);
    showToast('Impossible de charger les photos du dépôt', true);
  }
  return d;
}

async function loadDepots(){
  try{
    const cols = await depotColonnesLegeres();
    const { data, error } = await sb.from(DEPOT_TABLE).select(cols || '*').order('created_at', { ascending: false });
    if(error) throw error;
    if(!cols) (data || []).forEach(d => { d._complet = true; });
    return data || [];
  }catch(e){
    console.error('Erreur chargement dépôts :', e);
    showToast('Connexion au cloud impossible (dépôts)', true);
    return [];
  }
}

async function renderDepots(){
  document.getElementById('depot-list').innerHTML = '<div class="empty">Chargement…</div>';
  depots = await loadDepots();
  renderDepotList();
}

function renderDepotList(){
  const listEl = document.getElementById('depot-list');
  const emptyEl = document.getElementById('depot-empty-msg');

  if(!depots.length){
    listEl.innerHTML = '';
    let dropdown = document.getElementById('depot-recuperes-wrap');
    if(dropdown) dropdown.style.display = 'none';
    emptyEl.style.display = 'block';
    return;
  }
  emptyEl.style.display = 'none';

  const depotsActifs = depots.filter(d => d.statut !== 'recupere' && d.statut !== 'abandonne');
  const depotsRecuperes = depots.filter(d => d.statut === 'recupere' || d.statut === 'abandonne');

  if(!depotsActifs.length){
    listEl.innerHTML = '<div class="empty">Aucun dépôt en cours.</div>';
  } else {
    listEl.innerHTML = depotsActifs.map(d => {
      const badge = d.statut === 'abandonne'
        ? '<span class="badge" style="background:rgba(224,88,79,0.2);color:#e0584f;border:1px solid #e0584f;">Abandonné</span>'
        : '<span class="badge orange">Déposé</span>';
      return `
        <div class="list-item" data-depot-id="${escapeHtml(d.app_id)}" style="cursor:pointer;">
          <div style="display:flex;justify-content:space-between;align-items:center;gap:0.4rem;">
            <strong>${escapeHtml(d.prenom || '')} ${escapeHtml(d.nom || '')}</strong>
            ${badge}
          </div>
          <div style="color:#778;font-size:0.88rem;margin-top:0.2rem;">
            ${escapeHtml(d.appareil || '')}${depotMarqueDe(d) ? ' ' + escapeHtml(depotMarqueDe(d)) : ''} — déposé le ${escapeHtml(d.date_depot || '')}
          </div>
        </div>`;
    }).join('');
  }

  listEl.querySelectorAll('[data-depot-id]').forEach(card => {
    card.addEventListener('click', () => showDepotDetail(card.dataset.depotId));
  });

  // Appareils déjà récupérés : liste déroulante compacte plutôt que des fiches pleine largeur
  let wrap = document.getElementById('depot-recuperes-wrap');
  if(!wrap){
    wrap = document.createElement('div');
    wrap.id = 'depot-recuperes-wrap';
    wrap.style.marginTop = '0.8rem';
    wrap.innerHTML = `
      <label style="font-size:0.82rem;color:var(--text-muted);display:block;margin-bottom:0.4rem;">Appareils récupérés / abandonnés</label>
      <select id="depot-recuperes-select" style="width:100%;padding:0.6rem 0.8rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);"></select>
    `;
    listEl.parentElement.appendChild(wrap);
    document.getElementById('depot-recuperes-select').addEventListener('change', (e) => {
      if(e.target.value) showDepotDetail(e.target.value);
      e.target.value = '';
    });
  }

  const select = document.getElementById('depot-recuperes-select');
  if(!depotsRecuperes.length){
    wrap.style.display = 'none';
  } else {
    wrap.style.display = 'block';
    select.innerHTML = `<option value="">${depotsRecuperes.length} appareil${depotsRecuperes.length>1?'s':''} — sélectionner…</option>` +
      depotsRecuperes.map(d => `<option value="${escapeHtml(d.app_id)}">${escapeHtml(d.prenom||'')} ${escapeHtml(d.nom||'')} — ${escapeHtml(d.appareil||'')}${d.statut === 'abandonne' ? ' (abandonné)' : ' (récupéré)'}</option>`).join('');
  }
}

function dateFrLongFromISO(iso){
  if(!iso) return '';
  const d = new Date(iso + 'T00:00:00');
  return d.toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
}

// Trouve le CR déjà lié à ce dépôt, s'il existe
function findLinkedReportForDepot(d){
  let rep = reports.find(rep => !rep._isDraft && rep.depot_app_id === d.app_id);
  if(rep) return rep;
  // Repli pour les dossiers créés avant l'ajout du lien direct : même client, même appareil
  const memeClient = rep2 => (d.client_id && rep2.client_id === d.client_id) || (d.tel && rep2.tel === d.tel);
  const memeAppareil = rep2 => (rep2.appareil || '') === (d.appareil || '');
  return reports.find(rep2 => !rep2._isDraft && memeClient(rep2) && memeAppareil(rep2)) || null;
}

async function showDepotDetail(appId){
  const d = depots.find(x => x.app_id === appId);
  if(!d) return;
  currentDepot = d;
  await ensureDepotComplet(d);

  let depotPhotosArr = [];
  try{ depotPhotosArr = d.photos ? JSON.parse(d.photos) : []; }catch(e){ depotPhotosArr = []; }

  const rows = [
    ['Statut', d.statut === 'recupere' ? '<span class="badge green">Récupéré</span>' : d.statut === 'abandonne' ? '<span class="badge" style="background:rgba(224,88,79,0.2);color:#e0584f;border:1px solid #e0584f;">Abandonné</span>' : '<span class="badge orange">Déposé</span>'],
    ['Date de dépôt', dateFrLongFromISO(d.date_depot) + (d.heure_depot ? ' à ' + d.heure_depot : '')],
    ['Client', `${d.prenom || ''} ${d.nom || ''}`.trim()],
    ['Téléphone', d.tel],
    ['Email', d.email],
    ['Adresse', `${d.adresse || ''}, ${d.cp || ''} ${d.ville || ''}`],
    ['Appareil', d.appareil],
    ['Marque', depotMarqueDe(d)],
    ['Accessoires fournis', depotAccTexte(d)],
    ['Description', depotDescPropre(d)],
    ['Acompte versé', (parseFloat(d.acompte_montant) > 0) ? parseFloat(d.acompte_montant).toFixed(2) + ' €' + (d.acompte_mode ? ' (' + d.acompte_mode + ')' : '') + (d.acompte_date ? ' — le ' + new Date(d.acompte_date + 'T00:00:00').toLocaleDateString('fr-FR') : '') : ''],
  ];
  let html = '';
  rows.forEach(([label, value]) => {
    if(!value) return;
    const isStatut = label === 'Statut';
    const displayValue = isStatut ? value : escapeHtml(String(value));
    html += `<div style="margin-bottom:0.7rem;"><div style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted,#778);">${escapeHtml(label)}</div><div>${displayValue}</div></div>`;
  });

  if(depotPhotosArr.length){
    html += '<div style="margin-bottom:0.7rem;"><div style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted,#778);margin-bottom:0.4rem;">Photos</div>';
    html += '<div style="display:flex;gap:0.5rem;flex-wrap:wrap;">';
    depotPhotosArr.forEach(src => {
      html += `<img src="${src}" class="zoomable-photo" style="width:90px;height:90px;object-fit:contain;background:rgba(0,0,0,0.35);border-radius:8px;border:1px solid var(--border);cursor:pointer;">`;
    });
    html += '</div></div>';
  }

  document.getElementById('depot-detail-content').innerHTML = html;

  const statutBtn = document.getElementById('depot-detail-statut-btn');
  statutBtn.textContent = (d.statut === 'recupere' || d.statut === 'abandonne') ? 'Remettre en "Déposé"' : 'Rendre l\'appareil';

  document.getElementById('depot-detail-dispo-btn').style.display = (d.statut === 'recupere' || d.statut === 'abandonne') ? 'none' : 'inline-flex';

  const recuBtn = document.getElementById('depot-detail-recu-btn');
  if(d.statut === 'recupere' && d.signature_recuperation){
    recuBtn.style.display = 'inline-flex';
    recuBtn.textContent = 'Revoir le reçu';
    recuBtn.onclick = () => {
      generateRecuRemisePdf(d, d.signature_recuperation, d.date_recuperation, d.heure_recuperation);
    };
  } else if(d.statut === 'abandonne'){
    recuBtn.style.display = 'inline-flex';
    recuBtn.textContent = 'Revoir l\'attestation';
    recuBtn.onclick = () => {
      generateAttestationAbandonPdf(d, d.signature_abandon, d.date_abandon, d.heure_abandon, d.motif_abandon, d.abandon_a_distance);
    };
  } else {
    recuBtn.style.display = 'none';
  }

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-depot-detail').classList.add('active');

  const createCrBtn = document.getElementById('depot-detail-create-cr');
  createCrBtn.textContent = findLinkedReportForDepot(d) ? 'Voir le compte-rendu' : 'Faire le compte-rendu';
}

document.getElementById('depot-detail-back').addEventListener('click', () => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-depot').classList.add('active');
  document.querySelector('.tab-btn[data-view="depot"]').classList.add('active');
});

document.getElementById('depot-detail-delete-btn').addEventListener('click', async () => {
  if(!currentDepot) return;
  if(!confirm('Supprimer ce bon de dépôt ?')) return;
  try{
    const { error } = await sb.from(DEPOT_TABLE).delete().eq('app_id', currentDepot.app_id);
    if(error) throw error;
    showToast('Bon de dépôt supprimé');
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-depot').classList.add('active');
    document.querySelector('.tab-btn[data-view="depot"]').classList.add('active');
    renderDepots();
  }catch(e){
    console.error('Erreur suppression dépôt :', e);
    showToast('Échec de la suppression', true);
  }
});

document.getElementById('depot-detail-fiche-btn')?.addEventListener('click', () => {
  if(!currentDepot) return;
  generateFicheIdentificationPdf(currentDepot);
});

document.getElementById('depot-detail-statut-btn').addEventListener('click', async () => {
  if(!currentDepot) return;
  if(currentDepot.statut === 'recupere' || currentDepot.statut === 'abandonne'){
    // Remettre en "Déposé"
    try{
      const { error } = await sb.from(DEPOT_TABLE).update({ statut: 'depose' }).eq('app_id', currentDepot.app_id);
      if(error) throw error;
      currentDepot.statut = 'depose';
      showToast('Statut remis à "Déposé"');
      showDepotDetail(currentDepot.app_id);
    }catch(e){
      console.error('Erreur mise à jour statut dépôt :', e);
      showToast('Échec de la mise à jour', true);
    }
  } else {
    // Ouvrir la modale de remise avec signature
    openRendreAppareilModal();
  }
});

// --- Modale Rendre l'appareil ---
function openRendreAppareilModal(){
  if(!currentDepot) return;
  const d = currentDepot;
  const now = new Date();
  document.getElementById('rendre-date').value = now.toISOString().slice(0,10);
  document.getElementById('rendre-heure').value = now.toTimeString().slice(0,5);
  document.getElementById('rendre-abandon-toggle').checked = false;
  document.getElementById('rendre-sms-toggle').checked = true;
  document.getElementById('rendre-sms-row').style.display = 'flex';
  document.getElementById('rendre-abandon-fields').style.display = 'none';
  document.getElementById('rendre-abandon-motif').value = '';
  document.getElementById('rendre-abandon-distance').checked = false;
  document.getElementById('rendre-signature-wrap').style.display = 'none';
  document.getElementById('rendre-appareil-confirm').textContent = 'Confirmer la remise';
  updateRendreMention();
  document.getElementById('rendre-appareil-modal').style.display = 'flex';
  initRendreSignatureCanvas();
}

document.getElementById('rendre-abandon-toggle')?.addEventListener('change', (e) => {
  document.getElementById('rendre-abandon-fields').style.display = e.target.checked ? 'block' : 'none';
  document.getElementById('rendre-sms-row').style.display = e.target.checked ? 'none' : 'flex';
  document.getElementById('rendre-appareil-confirm').textContent = e.target.checked ? 'Confirmer l\'abandon' : 'Confirmer la remise';
  // Signature demandée uniquement pour un abandon fait en personne (pas pour une remise normale, ni un abandon à distance)
  const aDistance = document.getElementById('rendre-abandon-distance').checked;
  document.getElementById('rendre-signature-wrap').style.display = (e.target.checked && !aDistance) ? 'block' : 'none';
  updateRendreMention();
});
document.getElementById('rendre-abandon-distance')?.addEventListener('change', (e) => {
  document.getElementById('rendre-signature-wrap').style.display = e.target.checked ? 'none' : 'block';
  updateRendreMention();
});

document.getElementById('rendre-date')?.addEventListener('input', updateRendreMention);
document.getElementById('rendre-heure')?.addEventListener('input', updateRendreMention);
function updateRendreMention(){
  if(!currentDepot) return;
  const d = currentDepot;
  const dateVal = document.getElementById('rendre-date').value;
  const heureVal = document.getElementById('rendre-heure').value;
  const dateFmt = dateVal ? new Date(dateVal + 'T00:00:00').toLocaleDateString('fr-FR') : '';
  const clientName = `${d.prenom||''} ${d.nom||''}`.trim() || 'Client';
  const estAbandon = document.getElementById('rendre-abandon-toggle').checked;
  if(estAbandon){
    const aDistance = document.getElementById('rendre-abandon-distance').checked;
    document.getElementById('rendre-mention').textContent =
      `${clientName} déclare, ${aDistance ? 'à distance (téléphone/SMS)' : 'en personne'} le ${dateFmt} à ${heureVal}, ne pas souhaiter récupérer l'appareil "${d.appareil||'appareil'}" et renoncer expressément à sa restitution. Technik-Home est de ce fait libéré de toute obligation de conservation et pourra disposer librement de l'appareil.`;
  } else {
    document.getElementById('rendre-mention').textContent =
      `Je soussigné(e) ${clientName} reconnaît avoir récupéré l'appareil "${d.appareil||'appareil'}" en date du ${dateFmt} à ${heureVal}.`;
  }
}

function initRendreSignatureCanvas(){
  const canvas = document.getElementById('rendre-signature-canvas');
  const ctx = canvas.getContext('2d');
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * window.devicePixelRatio;
  canvas.height = 120 * window.devicePixelRatio;
  ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
  ctx.strokeStyle = '#1a1a2e';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  let drawing = false;
  function getPos(e){ const r = canvas.getBoundingClientRect(); const src = e.touches ? e.touches[0] : e; return { x: src.clientX - r.left, y: src.clientY - r.top }; }
  function start(e){ e.preventDefault(); drawing = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); }
  function move(e){ e.preventDefault(); if(!drawing) return; const p = getPos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); }
  function end(){ drawing = false; }
  canvas.onmousedown = start; canvas.onmousemove = move; canvas.onmouseup = end;
  canvas.ontouchstart = start; canvas.ontouchmove = move; canvas.ontouchend = end;
}

document.getElementById('rendre-signature-clear')?.addEventListener('click', () => {
  const canvas = document.getElementById('rendre-signature-canvas');
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
});

document.getElementById('rendre-appareil-cancel')?.addEventListener('click', () => {
  document.getElementById('rendre-appareil-modal').style.display = 'none';
});

// ---------- Reçu de remise d'appareil (PDF) ----------
function generateAttestationAbandonPdf(depot, signatureDataUrl, dateVal, heureVal, motif, aDistance){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit:'mm', format:'a4' });
  const W = 210, margin = 20;
  let y = 20;

  try{ doc.addImage('data:image/png;base64,' + LOGO_BASE64, 'PNG', margin, y, 30, 30); }catch(e){}

  doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(13,27,42);
  doc.text('TECHNIK-HOME', 58, y+7);
  doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(80,80,80);
  doc.text('Jonathan Waeytens — Technicien indépendant', 58, y+13);
  doc.text('165 rue Emile Zola, App. 1, Bât. A — 62300 Lens', 58, y+18);
  doc.text('Tél : 07 59 70 54 97 — technikhome.fr', 58, y+23);

  y += 38;
  doc.setDrawColor(224,88,79); doc.setLineWidth(0.8);
  doc.line(margin, y, W-margin, y);
  y += 8;

  doc.setFont('helvetica','bold'); doc.setFontSize(14); doc.setTextColor(13,27,42);
  doc.text('ATTESTATION D\'ABANDON D\'APPAREIL', W/2, y, {align:'center'});
  y += 10;

  const dateFr = dateVal ? new Date(dateVal + 'T00:00:00').toLocaleDateString('fr-FR', {day:'numeric',month:'long',year:'numeric'}) : '';

  doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(40,40,40);
  const introText = `Je soussigné(e) ${depot.prenom||''} ${depot.nom||''} déclare, ${aDistance ? 'à distance (par téléphone ou SMS)' : 'en personne'} le ${dateFr} à ${heureVal||''}, ne pas souhaiter récupérer l'appareil désigné ci-dessous, actuellement en possession de Technik-Home, et renoncer expressément à sa restitution.`;
  const introLines = doc.splitTextToSize(introText, W - margin*2);
  doc.text(introLines, margin, y);
  y += introLines.length * 5 + 8;

  doc.setFillColor(245,247,250);
  doc.roundedRect(margin, y, W-margin*2, 22, 3, 3, 'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(224,88,79);
  doc.text('CLIENT', margin+4, y+6);
  doc.setFont('helvetica','normal'); doc.setTextColor(40,40,40);
  doc.text(`Nom : ${depot.prenom||''} ${depot.nom||''}`, margin+4, y+13);
  if(depot.tel) doc.text(`Téléphone : ${depot.tel}`, margin+4, y+19);
  y += 28;

  doc.setFillColor(245,247,250);
  doc.roundedRect(margin, y, W-margin*2, 22, 3, 3, 'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(224,88,79);
  doc.text('APPAREIL ABANDONNÉ', margin+4, y+6);
  doc.setFont('helvetica','normal'); doc.setTextColor(40,40,40);
  doc.text(`Appareil : ${depot.appareil||''}`, margin+4, y+13);
  if(depot.marque || depot.modele) doc.text(`Marque / Modèle : ${depot.marque||''}${depot.modele?' — '+depot.modele:''}`, margin+4, y+19);
  y += 30;

  if(motif){
    doc.setFont('helvetica','italic'); doc.setFontSize(9); doc.setTextColor(90,90,90);
    const motifLines = doc.splitTextToSize(`Précision : ${motif}`, W - margin*2);
    doc.text(motifLines, margin, y);
    y += motifLines.length * 5 + 6;
  }

  doc.setFontSize(9); doc.setTextColor(100,100,100);
  const mentionText = "Cette attestation vaut renonciation expresse à la restitution de l'appareil. Technik-Home est de ce fait libéré de toute obligation de conservation et de restitution à compter de la date indiquée ci-dessus, et se réserve le droit de disposer librement de l'appareil (recyclage, don, destruction), sans qu'aucune réclamation ne puisse être formulée ultérieurement.";
  const mentionLines = doc.splitTextToSize(mentionText, W - margin*2);
  doc.text(mentionLines, margin, y);
  y += mentionLines.length * 5 + 10;

  doc.setFont('helvetica','italic'); doc.setFontSize(10); doc.setTextColor(40,40,40);
  doc.text(`Fait à Lens, le ${dateFr}`, margin, y);
  y += 10;

  if(signatureDataUrl){
    doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(80,80,80);
    doc.text('Signature du client', margin, y);
    y += 4;
    try{ doc.addImage(signatureDataUrl, 'PNG', margin, y, 70, 25); }catch(e){}
    y += 30;
  } else {
    doc.setFont('helvetica','italic'); doc.setFontSize(9); doc.setTextColor(130,130,130);
    doc.text(`Confirmation obtenue à distance (téléphone/SMS) — signature non disponible.`, margin, y);
    y += 15;
  }

  doc.setDrawColor(224,88,79); doc.setLineWidth(0.5);
  doc.line(margin, y, W-margin, y);
  y += 5;
  doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(130,130,130);
  doc.text('Technik-Home — SIRET : 795 114 263 00036 — TVA non applicable, art. 293B du CGI', W/2, y, {align:'center'});
  doc.setFont('helvetica','bold'); doc.setFontSize(10);
  doc.text('Réparer, c\'est notre nature.', W/2, y+5, {align:'center'});

  const filename = `attestation-abandon-${(depot.nom||'client').replace(/[^a-z0-9]/gi,'')}.pdf`;
  doc.save(filename);
}

function generateFicheIdentificationPdf(depot){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit:'mm', format:'a4' });
  const W = 210, margin = 20;
  let y = 25;

  try{ doc.addImage('data:image/png;base64,' + LOGO_BASE64, 'PNG', margin, y, 32, 32); }catch(e){}

  doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(13,27,42);
  doc.text('TECHNIK-HOME', 60, y+8);
  doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(80,80,80);
  doc.text('Réparation électroménager à domicile — 07 59 70 54 97', 60, y+15);

  y += 45;
  doc.setDrawColor(245,166,35); doc.setLineWidth(1);
  doc.line(margin, y, W-margin, y);
  y += 12;

  doc.setFont('helvetica','bold'); doc.setFontSize(22); doc.setTextColor(13,27,42);
  doc.text('FICHE D\'IDENTIFICATION', W/2, y, {align:'center'});
  y += 16;

  // Bloc client
  doc.setFillColor(245,247,250);
  doc.roundedRect(margin, y, W-margin*2, 30, 3, 3, 'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(245,166,35);
  doc.text('CLIENT', margin+6, y+8);
  doc.setFont('helvetica','bold'); doc.setFontSize(16); doc.setTextColor(13,27,42);
  doc.text(`${depot.prenom||''} ${depot.nom||''}`.trim() || '—', margin+6, y+18);
  doc.setFont('helvetica','normal'); doc.setFontSize(11); doc.setTextColor(60,60,60);
  doc.text(depot.tel || '', margin+6, y+25);
  y += 38;

  // Bloc appareil
  doc.setFillColor(245,247,250);
  const _accTxt = depotAccTexte(depot);
  const _accLignes = _accTxt ? doc.splitTextToSize('Accessoires : ' + _accTxt, W-margin*2-12) : [];
  const _hBloc = 40 + (_accLignes.length ? _accLignes.length * 5 + 3 : 0);
  doc.roundedRect(margin, y, W-margin*2, _hBloc, 3, 3, 'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(245,166,35);
  doc.text('APPAREIL', margin+6, y+8);
  doc.setFont('helvetica','bold'); doc.setFontSize(16); doc.setTextColor(13,27,42);
  doc.text(depot.appareil || '—', margin+6, y+18);
  doc.setFont('helvetica','normal'); doc.setFontSize(11); doc.setTextColor(60,60,60);
  const _marqueFiche = depotMarqueDe(depot);
  if(_marqueFiche) doc.text(_marqueFiche, margin+6, y+26);
  if(depot.modele) doc.text(depot.modele, margin+6, y+33);
  if(_accLignes.length){ doc.setFontSize(10); doc.text(_accLignes, margin+6, y+40); doc.setFontSize(11); }
  y += _hBloc + 8;

  // Référence + date de dépôt
  doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(80,80,80);
  const dateFmt = depot.date_depot ? new Date(depot.date_depot + 'T00:00:00').toLocaleDateString('fr-FR') : '';
  doc.text(`Réf. dossier : ${depot.app_id || ''}`, margin, y);
  doc.text(`Déposé le ${dateFmt}${depot.heure_depot ? ' à ' + depot.heure_depot : ''}`, W-margin, y, {align:'right'});
  y += 14;

  // Zone commentaire
  doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(13,27,42);
  doc.text('Commentaire', margin, y);
  y += 6;
  doc.setDrawColor(210,210,210); doc.setLineWidth(0.3);
  for(let i = 0; i < 5; i++){
    doc.line(margin, y, W-margin, y);
    y += 9;
  }
  y += 6;

  // Zone signature
  doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(13,27,42);
  doc.text('Signature', margin, y);
  y += 4;
  doc.setDrawColor(180,180,180); doc.setLineWidth(0.5);
  doc.rect(margin, y, W-margin*2, 32);
  // Signature du client au dépôt (si elle a été enregistrée)
  if(depot.signature_depot){
    try{ doc.addImage(depot.signature_depot, 'PNG', margin + 4, y + 2, 70, 28); }catch(e){ console.error('Signature dépôt non ajoutée au PDF', e); }
  }

  // Pied de page
  doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(150,150,150);
  doc.text('Technik-Home', W/2, 285, {align:'center'});

  const filename = `fiche-identification-${(depot.nom||'client').replace(/[^a-z0-9]/gi,'')}.pdf`;
  doc.save(filename);
}

function generateRecuRemisePdf(depot, signatureDataUrl, dateVal, heureVal){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit:'mm', format:'a4' });
  const W = 210, margin = 20;
  let y = 20;

  try{ doc.addImage('data:image/png;base64,' + LOGO_BASE64, 'PNG', margin, y, 30, 30); }catch(e){}

  doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(13,27,42);
  doc.text('TECHNIK-HOME', 58, y+7);
  doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(80,80,80);
  doc.text('Jonathan Waeytens — Technicien indépendant', 58, y+13);
  doc.text('165 rue Emile Zola, App. 1, Bât. A — 62300 Lens', 58, y+18);
  doc.text('Tél : 07 59 70 54 97 — technikhome.fr', 58, y+23);

  y += 38;
  doc.setDrawColor(245,166,35); doc.setLineWidth(0.8);
  doc.line(margin, y, W-margin, y);
  y += 8;

  doc.setFont('helvetica','bold'); doc.setFontSize(14); doc.setTextColor(13,27,42);
  doc.text('REÇU DE REMISE D\'APPAREIL', W/2, y, {align:'center'});
  y += 10;

  const dateFr = dateVal ? new Date(dateVal + 'T00:00:00').toLocaleDateString('fr-FR', {day:'numeric',month:'long',year:'numeric'}) : '';

  doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(40,40,40);
  const introText = `Je soussigné(e) ${depot.prenom||''} ${depot.nom||''}, atteste avoir récupéré ce jour, le ${dateFr} à ${heureVal||''}, l'appareil désigné ci-dessous, remis par Technik-Home, et n'avoir aucune réclamation à formuler à ce jour.`;
  const introLines = doc.splitTextToSize(introText, W - margin*2);
  doc.text(introLines, margin, y);
  y += introLines.length * 5 + 8;

  doc.setFillColor(245,247,250);
  doc.roundedRect(margin, y, W-margin*2, 22, 3, 3, 'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(245,166,35);
  doc.text('CLIENT', margin+4, y+6);
  doc.setFont('helvetica','normal'); doc.setTextColor(40,40,40);
  doc.text(`Nom : ${depot.prenom||''} ${depot.nom||''}`, margin+4, y+13);
  if(depot.tel) doc.text(`Téléphone : ${depot.tel}`, margin+4, y+19);
  y += 28;

  doc.setFillColor(245,247,250);
  const _accR = depotAccTexte(depot);
  const _accRL = _accR ? doc.splitTextToSize('Accessoires remis : ' + _accR, W-margin*2-8) : [];
  const _hR = 22 + (_accRL.length ? _accRL.length * 5 + 1 : 0);
  doc.roundedRect(margin, y, W-margin*2, _hR, 3, 3, 'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(245,166,35);
  doc.text('APPAREIL RESTITUÉ', margin+4, y+6);
  doc.setFont('helvetica','normal'); doc.setTextColor(40,40,40);
  doc.text(`Appareil : ${depot.appareil||''}`, margin+4, y+13);
  const _marqueR = depotMarqueDe(depot);
  if(_marqueR || depot.modele) doc.text(`Marque / Modèle : ${_marqueR}${depot.modele?' — '+depot.modele:''}`, margin+4, y+19);
  if(_accRL.length) doc.text(_accRL, margin+4, y+25);
  y += _hR + 8;

  doc.setFontSize(9); doc.setTextColor(100,100,100);
  const mentionText = "Ce reçu vaut décharge de responsabilité pour Technik-Home à compter de la date de remise indiquée ci-dessus.";
  const mentionLines = doc.splitTextToSize(mentionText, W - margin*2);
  doc.text(mentionLines, margin, y);
  y += mentionLines.length * 5 + 10;

  doc.setFont('helvetica','italic'); doc.setFontSize(10); doc.setTextColor(40,40,40);
  doc.text(`Fait à Lens, le ${dateFr}`, margin, y);
  y += 15;

  doc.setDrawColor(245,166,35); doc.setLineWidth(0.5);
  doc.line(margin, y, W-margin, y);
  y += 5;
  doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(130,130,130);
  doc.text('Technik-Home — SIRET : 795 114 263 00036 — TVA non applicable, art. 293B du CGI', W/2, y, {align:'center'});
  doc.text('Réparer, c\'est notre nature.', W/2, y+4, {align:'center'});

  const filename = `recu-remise-${(depot.nom||'client').replace(/[^a-z0-9]/gi,'')}.pdf`;
  doc.save(filename);
}

async function getNextDevisNumero(){
  const annee = new Date().getFullYear();
  if(!_agendaConfigCache){ try{ await getAgendaParams(); }catch(e){} }
  const override = _agendaConfigCache && _agendaConfigCache.numeroDevisOverride;
  if(override != null && override !== ''){
    const nextSeq = parseInt(override);
    try{
      await sb.from('agenda_config').update({ numero_devis_override: null }).eq('id', 1);
      _agendaConfigCache.numeroDevisOverride = null;
    }catch(e){ console.error('Erreur reset override devis :', e); }
    return { annee, sequence: nextSeq, numero: `DEVIS-${annee}-${String(nextSeq).padStart(4,'0')}` };
  }
  try{
    const { data, error } = await sb.from('devis').select('sequence').eq('annee', annee).order('sequence', { ascending: false }).limit(1);
    if(error) throw error;
    const nextSeq = (data && data.length) ? data[0].sequence + 1 : 1;
    return { annee, sequence: nextSeq, numero: `DEVIS-${annee}-${String(nextSeq).padStart(4,'0')}` };
  }catch(e){
    console.error('Erreur numérotation devis :', e);
    throw e;
  }
}

// ==================== FACTURATION ====================
let facturesLight = [];

// ==================== DEVIS ====================
let devisLight = [];

async function loadDevisLight(){
  try{
    const { data, error } = await sb.from('devis').select('app_id,numero,rapport_app_id,annee,sequence,statut,statut_client,motif_refus,date_reponse_client,date_emission').order('sequence', { ascending: false });
    if(error) throw error;
    devisLight = data || [];
    try{ if(document.getElementById('view-list')?.classList.contains('active')) renderList(); }catch(_){}
  }catch(e){
    console.error('Erreur chargement devis :', e);
    devisLight = [];
  }
}

// Statut « En devis » : suit la réponse du client (devis accepté -> En attente de pièce ; refusé / expiré -> Terminée)
async function synchroStatutsEnDevis(){
  try{
    if(typeof reports === 'undefined' || !Array.isArray(reports)) return;
    const encours = reports.filter(r => !r._isDraft && r.statut === 'En_devis' && r.id);
    if(!encours.length) return;
    const { data, error } = await sb.from('devis').select('app_id,rapport_app_id,statut_client,motif_refus,date_emission').in('rapport_app_id', encours.map(r => r.id));
    if(error || !data) return;
    let change = 0;
    for(const r of encours){
      const liste = data.filter(d => d.rapport_app_id === r.id).sort((x, y) => String(y.date_emission || '').localeCompare(String(x.date_emission || '')));
      const dv = liste[0];
      if(!dv) continue;
      if(dv.statut_client === 'accepte'){
        r.statut = 'Attente_piece';
        try{ await saveReportToSupabase(r); change++; }catch(e){ console.error('Statut En devis :', e); r.statut = 'En_devis'; }
      } else if(dv.statut_client === 'refuse' || dv.statut_client === 'expire'){
        // Même nettoyage que le refus saisi à la main : pièce retirée du montant, dossier classé
        try{ await classerDevisSansSuite(dv.app_id, r.id, dv.motif_refus || (dv.statut_client === 'expire' ? 'Sans suite : devis expiré' : 'Refusé par le client'), dv.statut_client); change++; }
        catch(e){ console.error('Statut En devis (refus) :', e); }
      }
    }
    if(change && typeof renderList === 'function'){ renderList(); showToast('Statut du dossier mis à jour suite à la réponse au devis'); }
  }catch(e){ console.error('synchroStatutsEnDevis :', e); }
}

async function loadFacturesLight(){
  try{
    const { data, error } = await sb.from('factures').select('app_id,numero,rapport_app_id,annee,sequence').order('sequence', { ascending: false });
    if(error) throw error;
    // Les factures complémentaires (app_id 'factc_…') ne doivent jamais remplacer la facture principale du dossier
    facturesLight = (data || []).filter(f => !String(f.app_id || '').startsWith('factc_'));
  }catch(e){
    console.error('Erreur chargement factures :', e);
    facturesLight = [];
  }
}

async function previewProchainsNumeros(params){
  const annee = new Date().getFullYear();

  // Facture
  try{
    if(params.numeroFactureOverride != null && params.numeroFactureOverride !== ''){
      document.getElementById('p-numero-preview-facture').textContent = `FACT-${annee}-${String(params.numeroFactureOverride).padStart(4,'0')}`;
    } else {
      const { data } = await sb.from('factures').select('sequence').eq('annee', annee).order('sequence', { ascending: false }).limit(1);
      const next = (data && data.length) ? data[0].sequence + 1 : 1;
      document.getElementById('p-numero-preview-facture').textContent = `FACT-${annee}-${String(next).padStart(4,'0')}`;
    }
  }catch(e){
    document.getElementById('p-numero-preview-facture').textContent = '—';
  }

  // Devis
  try{
    if(params.numeroDevisOverride != null && params.numeroDevisOverride !== ''){
      document.getElementById('p-numero-preview-devis').textContent = `DEVIS-${annee}-${String(params.numeroDevisOverride).padStart(4,'0')}`;
    } else {
      const { data } = await sb.from('devis').select('sequence').eq('annee', annee).order('sequence', { ascending: false }).limit(1);
      const next = (data && data.length) ? data[0].sequence + 1 : 1;
      document.getElementById('p-numero-preview-devis').textContent = `DEVIS-${annee}-${String(next).padStart(4,'0')}`;
    }
  }catch(e){
    document.getElementById('p-numero-preview-devis').textContent = '—';
  }
}

async function getNextFactureNumero(){
  const annee = new Date().getFullYear();
  if(!_agendaConfigCache){ try{ await getAgendaParams(); }catch(e){} }
  const override = _agendaConfigCache && _agendaConfigCache.numeroFactureOverride;
  if(override != null && override !== ''){
    const nextSeq = parseInt(override);
    // Consommer l'override : il ne s'applique qu'une seule fois
    try{
      await sb.from('agenda_config').update({ numero_facture_override: null }).eq('id', 1);
      _agendaConfigCache.numeroFactureOverride = null;
    }catch(e){ console.error('Erreur reset override facture :', e); }
    return { annee, sequence: nextSeq, numero: `FACT-${annee}-${String(nextSeq).padStart(4,'0')}` };
  }
  try{
    const { data, error } = await sb.from('factures').select('sequence').eq('annee', annee).order('sequence', { ascending: false }).limit(1);
    if(error) throw error;
    const nextSeq = (data && data.length) ? data[0].sequence + 1 : 1;
    return { annee, sequence: nextSeq, numero: `FACT-${annee}-${String(nextSeq).padStart(4,'0')}` };
  }catch(e){
    console.error('Erreur numérotation facture :', e);
    throw e;
  }
}

// Nettoie une référence pièce qui contiendrait déjà un wrapper "(Réf. ...)" ou "Réf. ...",
// pour éviter de le dupliquer quand on reformate "(Réf. X)" nous-mêmes.
function cleanRef(ref){
  if(!ref) return '';
  return String(ref).replace(/^\(?\s*R[ée]f\.?\s*:?\s*/i, '').replace(/\)\s*$/, '').trim();
}
// Nettoie un nom de pièce des virgules/espaces parasites en fin de chaîne
function cleanNom(nom){
  return String(nom || '').replace(/\s*,\s*$/, '').trim();
}

// Rappel « Devis à faire » : case des anciens dossiers, ou dossier « En devis » sans devis créé
function devisAFaire(r){
  if(!r || r._isDraft) return false;
  if(r['devis-a-faire']) return true;
  return r.statut === 'En_devis' && !(typeof devisLight !== 'undefined' && devisLight.find(d => d.rapport_app_id === r.id));
}

function buildFactureLignes(r){
  const lignes = [];
  const mo = parseFloat(r['cout-mo']) || 0;
  if(mo > 0){
    const marqueModele = `${r.marque||''} ${r.modele||''}`.trim();
    const descMo = [r.appareil||'', marqueModele].filter(Boolean).join(' — ');
    lignes.push({ designation: 'Main d\'œuvre', description: descMo, quantite: 1, prix_unitaire: mo, total: mo });
  }
  // Prestations complémentaires (ex : réparation de carte) : lignes à part, en plus du forfait, jamais en « Pièce »
  prestationsDe(r).forEach(p => {
    const px = parseFloat(p.prix) || 0;
    lignes.push({ designation: 'Prestation', description: (p.libelle || '').trim() || 'Prestation complémentaire', quantite: 1, prix_unitaire: px, total: px });
  });
  const pieces = (Array.isArray(r.piecesPosees) && r.piecesPosees.length)
    ? r.piecesPosees
    : (r.pieceDeposeNom
        ? [{ nom: r.pieceDeposeNom, ref: r.pieceDeposeRef, garantie: '3 mois' }]
        : (Array.isArray(r.stockPieces) && r.stockPieces.length
            ? r.stockPieces.map(p => ({ nom: p.nom, ref: p.ref, garantie: p.garantie || '3 mois' }))
            : []));
  const coutPieces = parseFloat(r['cout-pieces']) || 0;
  if(pieces.length){
    // Si les pièces viennent du stock, chacune a déjà son propre prix (prix_vente) ;
    // sinon (pose-pièce, garantie), on répartit le total également entre les lignes.
    const stockAvecPrix = Array.isArray(r.stockPieces) && r.stockPieces.length === pieces.length && r.stockPieces.every(p => p.prix_vente);
    pieces.forEach((p, i) => {
      const desc = cleanNom(p.nom) || 'Pièce détachée';
      const refClean = cleanRef(p.ref);
      const prixLigne = stockAvecPrix ? (parseFloat(r.stockPieces[i].prix_vente) || 0) : (coutPieces / pieces.length);
      lignes.push({ designation: 'Pièce', description: desc + (refClean ? ` (Réf. ${refClean})` : ''), garantie: p.garantie || '3 mois', quantite: 1, prix_unitaire: prixLigne, total: prixLigne });
    });
  } else if(Array.isArray(r.piecesCommandees) && r.piecesCommandees.length){
    const piecesFacturables = r.piecesCommandees.filter(p => p.statutClient !== 'refusee');
    const prixBase = piecesFacturables.map(p => parseFloat(p.prixVente) || 0);
    const sommePieces = prixBase.reduce((s, v) => s + v, 0);
    // Frais de livraison : intégrés dans le prix des pièces (jamais en ligne séparée),
    // répartis au prorata du prix de chaque pièce, arrondis au centime (le reste va sur la dernière).
    const livraisonRestante = (coutPieces - sommePieces) > 0.01 ? (coutPieces - sommePieces) : 0;
    let livraisonDistribuee = 0;
    piecesFacturables.forEach((p, i) => {
      let part = 0;
      if(livraisonRestante > 0){
        if(i === piecesFacturables.length - 1){
          part = livraisonRestante - livraisonDistribuee;
        } else {
          part = Math.round((sommePieces > 0 ? livraisonRestante * prixBase[i] / sommePieces : livraisonRestante / piecesFacturables.length) * 100) / 100;
          livraisonDistribuee += part;
        }
      }
      const prix = Math.round((prixBase[i] + part) * 100) / 100;
      const nomClean = cleanNom(p.nom) || 'Pièce détachée';
      const refClean = cleanRef(p.ref);
      lignes.push({ designation: 'Pièce', description: nomClean + (refClean ? ` (Réf. ${refClean})` : ''), garantie: '3 mois', quantite: 1, prix_unitaire: prix, total: prix });
    });
    if(!piecesFacturables.length && coutPieces > 0.01){
      lignes.push({ designation: 'Pièce', description: (r['piece-desc'] || '').trim() || 'Pièce détachée', garantie: '3 mois', quantite: 1, prix_unitaire: coutPieces, total: coutPieces });
    }
  } else if(coutPieces > 0){
    const descCommande = (r['piece-desc'] || '').trim();
    lignes.push({ designation: 'Pièce', description: descCommande || 'Pièce détachée', garantie: '3 mois', quantite: 1, prix_unitaire: coutPieces, total: coutPieces });
  }
  const depl = parseFloat(r['cout-deplacement']) || 0;
  if(depl > 0){
    lignes.push({ designation: 'Déplacement', description: '', quantite: 1, prix_unitaire: depl, total: depl });
  }
  return lignes;
}

function generateFacturePdf(r, numero, lignes, montantTotal, dateEmission, remise){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit:'mm', format:'a4' });
  const W = 210, margin = 20;
  let y = 20;

  try{ doc.addImage('data:image/png;base64,' + LOGO_BASE64, 'PNG', margin, y, 26, 26); }catch(e){}
  doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(13,27,42);
  doc.text('TECHNIK-HOME', 54, y+6);
  doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(80,80,80);
  doc.text('Jonathan Waeytens — Entrepreneur Individuel (EI)', 54, y+11);
  doc.text('165 rue Emile Zola, App. 1, Bât. A — 62300 Lens', 54, y+16);
  doc.text('SIRET : 795 114 263 00036 — SIREN : 795 114 263', 54, y+21);
  doc.text('Tél : 07 59 70 54 97', 54, y+26);

  y += 34;
  doc.setDrawColor(245,166,35); doc.setLineWidth(0.8);
  doc.line(margin, y, W-margin, y);
  y += 8;

  doc.setFont('helvetica','bold'); doc.setFontSize(15); doc.setTextColor(13,27,42);
  doc.text(`FACTURE N° ${numero}`, margin, y);
  y += 6;
  const dateFr = new Date(dateEmission + 'T00:00:00').toLocaleDateString('fr-FR', {day:'numeric',month:'long',year:'numeric'});
  doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(80,80,80);
  doc.text(`Date d'émission : ${dateFr}`, margin, y);
  y += 5;
  if(r.date){
    const datePrestFr = new Date(r.date + 'T00:00:00').toLocaleDateString('fr-FR', {day:'numeric',month:'long',year:'numeric'});
    doc.text(`Date de la prestation : ${datePrestFr}`, margin, y);
    y += 5;
  }
  y += 4;

  const clientLignesFacture = [];
  if(r['type-client'] === 'professionnel' && r['entreprise-nom']) clientLignesFacture.push(`Entreprise : ${r['entreprise-nom']}`);
  if(r['type-client'] === 'professionnel' && r['entreprise-siret']) clientLignesFacture.push(`SIRET : ${r['entreprise-siret']}`);
  clientLignesFacture.push(`${r.adresse||''}, ${r.cp||''} ${r.ville||''}`.trim());
  if(r.tel) clientLignesFacture.push(`Tél : ${r.tel}`);
  if(r.email) clientLignesFacture.push(`Email : ${r.email}`);
  const clientBoxHeightFacture = 20 + (clientLignesFacture.length - 1) * 5;

  doc.setFillColor(245,247,250);
  doc.roundedRect(margin, y, W-margin*2, clientBoxHeightFacture, 3, 3, 'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(245,166,35);
  doc.text('CLIENT', margin+4, y+6);
  doc.setFont('helvetica','normal'); doc.setTextColor(40,40,40); doc.setFontSize(9.5);
  doc.text(`${r.prenom||''} ${r.nom||''}`.trim(), margin+4, y+12);
  clientLignesFacture.forEach((ligne, i) => {
    doc.text(ligne, margin+4, y+17+i*5);
  });
  y += clientBoxHeightFacture + 8;

  if(r.appareil || r.marque || r.modele){
    const appareilLignes = [];
    if(r.marque || r.modele) appareilLignes.push(`${r.marque||''} ${r.modele||''}`.trim());
    const appareilBoxHeight = 20 + Math.max(appareilLignes.length - 1, 0) * 5;

    doc.setFillColor(245,247,250);
    doc.roundedRect(margin, y, W-margin*2, appareilBoxHeight, 3, 3, 'F');
    doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(245,166,35);
    doc.text('APPAREIL', margin+4, y+6);
    doc.setFont('helvetica','normal'); doc.setTextColor(40,40,40); doc.setFontSize(9.5);
    doc.text(r.appareil || '', margin+4, y+12);
    appareilLignes.forEach((ligne, i) => {
      doc.text(ligne, margin+4, y+17+i*5);
    });
    y += appareilBoxHeight + 8;
  }

  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(245,166,35);
  doc.text('Nature de l\'opération : Prestation de services', margin, y);
  y += 8;

  // Tableau des lignes
  doc.setFillColor(13,27,42);
  doc.rect(margin, y, W-margin*2, 8, 'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.setTextColor(255,255,255);
  doc.text('Désignation', margin+3, y+5.5);
  doc.text('Qté', W-margin-45, y+5.5);
  doc.text('Prix unit.', W-margin-32, y+5.5);
  doc.text('Total', W-margin-12, y+5.5, {align:'right'});
  y += 8;

  doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(40,40,40);
  lignes.forEach((l, i) => {
    let descText = '';
    if(l.description){
      descText = l.description;
      if(l.garantie) descText += `  —  Garantie : ${l.garantie}`;
    }
    const descLines = descText ? doc.splitTextToSize(descText, 130) : [];
    const rowHeight = descLines.length ? 7 + descLines.length * 4.2 : 7;
    if(i % 2 === 1){ doc.setFillColor(248,249,250); doc.rect(margin, y, W-margin*2, rowHeight, 'F'); }

    doc.setFont('helvetica','bold'); doc.setTextColor(40,40,40);
    doc.text(l.designation, margin+3, y+5);
    doc.setFont('helvetica','normal');
    doc.text(String(l.quantite), W-margin-45, y+5);
    doc.text(l.prix_unitaire.toFixed(2)+' €', W-margin-32, y+5);
    doc.text(l.total.toFixed(2)+' €', W-margin-3, y+5, {align:'right'});

    if(descLines.length){
      doc.setFont('helvetica','italic'); doc.setFontSize(8); doc.setTextColor(100,100,100);
      doc.text(descLines, margin+3, y+10);
      doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(40,40,40);
    }

    y += rowHeight;
  });

  y += 3;
  doc.setDrawColor(220,220,220); doc.line(margin, y, W-margin, y);
  y += 8;

  if(remise && remise.montantDeduit > 0){
    const sousTotal = montantTotal + remise.montantDeduit;
    doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(80,80,80);
    doc.text('Sous-total', margin, y);
    doc.text(sousTotal.toFixed(2)+' €', W-margin-3, y, {align:'right'});
    y += 6;
    const remiseLabel = remise.type === 'pct' ? `Remise (${remise.valeur}%)` : 'Remise';
    doc.setTextColor(224,88,79);
    doc.text(remiseLabel, margin, y);
    doc.text('-' + remise.montantDeduit.toFixed(2)+' €', W-margin-3, y, {align:'right'});
    y += 8;
  }

  doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(13,27,42);
  doc.text('TOTAL TTC À PAYER', margin, y);
  doc.text(montantTotal.toFixed(2)+' €', W-margin-3, y, {align:'right'});
  y += 10;

  doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(90,90,90);
  const tvaLines = doc.splitTextToSize("TVA non applicable, articles 293 B du Code général des impôts (CGI) et 223-21 du Code des impositions sur les biens et services (CIBS)", W-margin*2);
  doc.text(tvaLines, margin, y);
  y += tvaLines.length*4 + 4;

  if(r['paiement-moyen'] === 'Mixte'){
    const esp = parseFloat(r['paiement-especes']) || 0;
    const cb = parseFloat(r['paiement-carte']) || 0;
    doc.text(`Mode de paiement : Mixte — Espèces : ${esp.toFixed(2)} € / Carte bancaire : ${cb.toFixed(2)} €`, margin, y);
  } else {
    doc.text(`Mode de paiement : ${r['paiement-moyen'] || 'CB ou espèces'}`, margin, y);
  }
  y += 4;
  const dateFrPaiement = r.date ? new Date(r.date + 'T00:00:00').toLocaleDateString('fr-FR', {day:'numeric',month:'long',year:'numeric'}) : dateFr;
  if(r['paiement-statut'] === 'Paye_total' || r['paiement-statut'] === 'Gratuit'){
    doc.setFont('helvetica','bold'); doc.setTextColor(63,191,111);
    doc.text(`Payé le ${dateFrPaiement}`, margin, y);
    doc.setFont('helvetica','normal'); doc.setTextColor(90,90,90);
    y += 4;
  } else if(r['paiement-statut'] === 'Acompte'){
    doc.setFont('helvetica','bold'); doc.setTextColor(245,166,35);
    doc.text(`Acompte versé le ${dateFrPaiement}`, margin, y);
    doc.setFont('helvetica','normal'); doc.setTextColor(90,90,90);
    y += 4;
  }
  doc.text('Conditions de règlement : Payable comptant à réception', margin, y);
  y += 4;
  doc.text("Pénalités de retard : taux BCE + 10 points — Indemnité forfaitaire de recouvrement : 40 €", margin, y);
  y += 4;
  doc.text('Escompte pour paiement anticipé : néant', margin, y);
  y += 12;

  doc.setDrawColor(245,166,35); doc.setLineWidth(0.5);
  doc.line(margin, y, W-margin, y);
  y += 6;
  doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.setTextColor(13,27,42);
  doc.text('Garanties', margin, y);
  y += 5;
  doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(90,90,90);
  const garLines = doc.splitTextToSize("Main d'œuvre garantie 15 jours à compter de la date d'intervention. Pièces posées : garanties 3 mois à compter de la date d'intervention, sans préjudice de la garantie légale de conformité et de la garantie des vices cachés. Conditions générales de vente complètes disponibles sur technikhome.fr/cgv.html", W-margin*2);
  doc.text(garLines, margin, y);
  y += garLines.length*4 + 6;

  const ribIban = (_agendaConfigCache && _agendaConfigCache.ribIban) || '';
  if(ribIban){
    doc.setDrawColor(220,220,220); doc.line(margin, y, W-margin, y);
    y += 6;
    doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.setTextColor(13,27,42);
    doc.text('Coordonnées bancaires (règlement par virement)', margin, y);
    y += 5;
    doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(90,90,90);
    if(_agendaConfigCache.ribTitulaire){
      const titulaireLines = doc.splitTextToSize(`Titulaire : ${_agendaConfigCache.ribTitulaire}`, W - margin*2);
      doc.text(titulaireLines, margin, y);
      y += titulaireLines.length * 4.5;
    }
    doc.text(`IBAN : ${ribIban}`, margin, y); y += 4.5;
    if(_agendaConfigCache.ribBic){ doc.text(`BIC : ${_agendaConfigCache.ribBic}`, margin, y); y += 4.5; }
    y += 2;
  }

  doc.setFont('helvetica','bold'); doc.setFontSize(10); doc.setTextColor(130,130,130);
  doc.text('Réparer, c\'est notre nature.', W/2, Math.max(y + 5, 280), {align:'center'});

  return doc;
}

// Génère et enregistre une facture pour ce dossier. Retourne {numero, montant_total, pdf_base64, app_id} ou null si aucun montant.
async function genererFacturePourDossier(r){
  const lignes = buildFactureLignes(r);
  if(!lignes.length) return null;
  const montantTotal = lignes.reduce((s,l) => s + l.total, 0);
  const { annee, sequence, numero } = await getNextFactureNumero();
  const dateEmission = todayISO();

  const doc = generateFacturePdf(r, numero, lignes, montantTotal, dateEmission);
  const pdfBase64 = doc.output('datauristring').split(',')[1];

  const factureAppId = 'fact_' + Date.now();
  const { error } = await sb.from('factures').insert({
    app_id: factureAppId,
    numero, annee, sequence,
    date_emission: dateEmission,
    date_prestation: r.date || null,
    rapport_app_id: r.id,
    client_nom: r.nom || '',
    client_prenom: r.prenom || '',
    client_adresse: r.adresse || '',
    client_cp: r.cp || '',
    client_ville: r.ville || '',
    lignes: JSON.stringify(lignes),
    montant_total: montantTotal,
    mode_paiement: r['paiement-moyen'] || '',
    pdf_base64: pdfBase64
  });
  if(error) throw error;

  facturesLight.push({ app_id: factureAppId, numero, rapport_app_id: r.id, annee, sequence });
  return { app_id: factureAppId, numero, montant_total: montantTotal, pdf_base64: pdfBase64 };
}

// ---------- Facture complémentaire (pièce ajoutée sur un dossier déjà terminé) ----------
async function envoyerFactureComplement(r, cp){
  const emailCible = await getEmailAJour(r);
  if(!emailCible){ showToast('Email du client manquant', true); return; }
  const { data, error } = await sb.from('factures').select('numero,montant_total,pdf_base64').eq('app_id', cp.facture_app_id).single();
  if(error) throw error;
  const res = await sb.functions.invoke('send-facture', {
    body: { email: emailCible, nom: r.nom, prenom: r.prenom, numero: data.numero, montant: data.montant_total, pdf_base64: data.pdf_base64 }
  });
  if(res.error) throw res.error;
  showToast('Facture envoyée au client');
}

function ouvrirComplementFacture(r){
  const ov = document.createElement('div');
  ov.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.6);z-index:9999;display:flex;align-items:center;justify-content:center;padding:1rem;';
  const inp = 'width:100%;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.95rem;box-sizing:border-box;margin-bottom:0.6rem;';
  ov.innerHTML = `<div style="background:var(--card-bg);border:1px solid var(--border);border-radius:12px;padding:1.2rem;max-width:440px;width:100%;max-height:90vh;overflow-y:auto;">
    <h3 style="margin:0 0 0.4rem;">Facture complémentaire</h3>
    <p style="font-size:0.8rem;color:var(--text-muted);margin:0 0 0.8rem;">La facture d'origine ne change pas. Seul ce complément est facturé (nouveau numéro).</p>
    <label>Pièce (nom)</label><input id="cpl-nom" type="text" style="${inp}" placeholder="ex : Résistance chauffante">
    <label>Référence (facultatif)</label><input id="cpl-ref" type="text" style="${inp}">
    <label>Prix facturé au client pour la pièce (€, livraison incluse)</label><input id="cpl-prix" type="number" step="0.01" min="0" inputmode="decimal" style="${inp}">
    <label>Coût réel d'achat de la pièce (€, livraison comprise)</label><input id="cpl-cout" type="number" step="0.01" min="0" inputmode="decimal" style="${inp}">
    <label>Main-d'œuvre complémentaire (€, facultatif)</label><input id="cpl-mo" type="number" step="0.01" min="0" inputmode="decimal" style="${inp}">
    <label>Déplacement complémentaire (€, facultatif)</label><input id="cpl-depl" type="number" step="0.01" min="0" inputmode="decimal" style="${inp}">
    <label>Mode de paiement</label><select id="cpl-moyen" style="${inp}"><option>Espèces</option><option>Carte bancaire</option><option>Virement</option></select>
    <div style="display:flex;gap:0.5rem;justify-content:flex-end;margin-top:0.4rem;"><button class="btn btn-outline" id="cpl-cancel">Annuler</button><button class="btn btn-primary" id="cpl-ok">Créer la facture</button></div>
  </div>`;
  document.body.appendChild(ov);
  ov.querySelector('#cpl-cancel').onclick = () => ov.remove();
  ov.querySelector('#cpl-ok').onclick = async () => {
    const nom = ov.querySelector('#cpl-nom').value.trim();
    const ref = ov.querySelector('#cpl-ref').value.trim();
    const prix = parseFloat(ov.querySelector('#cpl-prix').value) || 0;
    const cout = parseFloat(ov.querySelector('#cpl-cout').value) || 0;
    const mo = parseFloat(ov.querySelector('#cpl-mo').value) || 0;
    const depl = parseFloat(ov.querySelector('#cpl-depl').value) || 0;
    const moyen = ov.querySelector('#cpl-moyen').value;
    if(prix > 0 && !nom){ showToast('Indique le nom de la pièce', true); return; }
    const total = prix + mo + depl;
    if(total <= 0){ showToast('Aucun montant à facturer', true); return; }
    const btn = ov.querySelector('#cpl-ok'); btn.disabled = true; btn.textContent = 'Création…';
    try{
      const lignes = [];
      if(mo > 0) lignes.push({ designation: 'Main d\'œuvre', description: [r.appareil, `${r.marque||''} ${r.modele||''}`.trim()].filter(Boolean).join(' — '), quantite: 1, prix_unitaire: mo, total: mo });
      if(prix > 0) lignes.push({ designation: 'Pièce', description: (cleanNom(nom) || 'Pièce détachée') + (cleanRef(ref) ? ` (Réf. ${cleanRef(ref)})` : ''), garantie: '3 mois', quantite: 1, prix_unitaire: prix, total: prix });
      if(depl > 0) lignes.push({ designation: 'Déplacement', description: '', quantite: 1, prix_unitaire: depl, total: depl });
      const { annee, sequence, numero } = await getNextFactureNumero();
      const dateEmission = todayISO();
      const rc = { ...r, date: dateEmission, 'paiement-moyen': moyen, 'paiement-statut': 'Paye_total', 'paiement-especes': '', 'paiement-carte': '' };
      const doc = generateFacturePdf(rc, numero, lignes, total, dateEmission);
      const pdfBase64 = doc.output('datauristring').split(',')[1];
      const factureAppId = 'factc_' + Date.now();
      const { error } = await sb.from('factures').insert({
        app_id: factureAppId, numero, annee, sequence,
        date_emission: dateEmission, date_prestation: dateEmission, rapport_app_id: r.id,
        client_nom: r.nom || '', client_prenom: r.prenom || '', client_adresse: r.adresse || '',
        client_cp: r.cp || '', client_ville: r.ville || '',
        lignes: JSON.stringify(lignes), montant_total: total, mode_paiement: moyen, pdf_base64: pdfBase64
      });
      if(error) throw error;
      const cp = { facture_app_id: factureAppId, numero, date: dateEmission, nom, ref, piece: prix, cout, mo, depl, total };
      r.complements = [...(Array.isArray(r.complements) ? r.complements : []), cp];
      const idx = reports.findIndex(x => x.id === r.id);
      if(idx !== -1) reports[idx].complements = r.complements;
      await saveReportToSupabase(r);
      ov.remove();
      showToast(`Facture ${numero} créée`);
      showDetail(reports[idx] || r);
      if(await getEmailAJour(r) && confirm(`Envoyer la facture ${numero} (${total.toFixed(2)} €) au client par email ?`)){
        try{ await envoyerFactureComplement(r, cp); }catch(e){ console.error(e); showToast('Échec de l\'envoi', true); }
      }
    }catch(e){
      console.error('Erreur facture complémentaire :', e);
      showToast('Échec de la création de la facture', true);
      btn.disabled = false; btn.textContent = 'Créer la facture';
    }
  };
}

// Récupère la facture existante d'un dossier, ou en génère une nouvelle si aucune n'existe encore.
async function getOuGenererFacture(r){
  const existante = facturesLight.find(f => f.rapport_app_id === r.id);
  if(existante){
    const { data, error } = await sb.from('factures').select('app_id,numero,montant_total,pdf_base64').eq('app_id', existante.app_id).single();
    if(error) throw error;
    return data;
  }
  return await genererFacturePourDossier(r);
}

// Envoie le compte-rendu ET la facture au client, en parallèle pour aller plus vite.
// Génère la facture si elle n'existe pas encore. Ne fait rien tant que le dossier n'est pas terminé.
// Prépare tout ce qui est nécessaire à l'envoi (PDF + facture) — purement local/rapide,
// séparé de l'envoi réseau lui-même pour permettre la reprise sans tout regénérer.
async function preparerEnvoi(r){
  if(!['Terminée','Non_reparable'].includes(r.statut)){
    throw new Error('Le dossier doit être marqué "Terminée" avant de pouvoir envoyer');
  }
  const emailCible = await getEmailAJour(r);
  if(!emailCible) throw new Error('Email du client manquant');

  const [pdfBytes, facture] = await Promise.all([
    generatePdfFor(r, 'email'),
    getOuGenererFacture(r)
  ]);
  const pdfBase64Cr = arrayBufferToBase64(pdfBytes);
  return { emailCible, pdfBase64Cr, facture };
}

// L'envoi réseau proprement dit — seule partie qui peut échouer sur un réseau faible,
// et donc la seule qu'on relance en cas de reprise (pas besoin de régénérer le PDF).
async function envoyerEmailsPrepares(r, { emailCible, pdfBase64Cr, facture }){
  const envois = [
    sb.functions.invoke('send-compte-rendu', {
      body: {
        email: emailCible, nom: r.nom, prenom: r.prenom, appareil: r.appareil, ref: r.ref,
        pdf_base64: pdfBase64Cr, include_conseils: !!r['conseils-entretien']
      }
    })
  ];
  if(facture){
    envois.push(sb.functions.invoke('send-facture', {
      body: { email: emailCible, nom: r.nom, prenom: r.prenom, numero: facture.numero, montant: facture.montant_total, pdf_base64: facture.pdf_base64 }
    }));
  }
  const resultats = await Promise.all(envois);
  for(const { error } of resultats){
    if(error) throw error;
  }
}

async function finaliserEnvoiReussi(r){
  r.documents_envoyes = true;
  r['facture-creee'] = true;
  const idx = reports.findIndex(rep => rep.id === r.id);
  if(idx !== -1){ reports[idx].documents_envoyes = true; reports[idx]['facture-creee'] = true; }
  await saveReportToSupabase(r);
  // Rafraîchir les boutons concernés, s'ils sont visibles à l'écran à ce moment-là
  if(currentDetailReport && currentDetailReport.id === r.id){
    updateTerminerButton(r);
    applyTerminerStyle(document.getElementById('detail-email-btn'), r);
  }
  if(currentId === r.id){
    applyTerminerStyle(document.getElementById('email-btn'), r);
  }
  renderList();
}

// --- Envoi en arrière-plan avec reprise automatique en cas d'échec ---
window._envoisEnCours = {};

function renderEnvoiBanner(){
  const banner = document.getElementById('envoi-banner');
  const liste = document.getElementById('envoi-banner-liste');
  if(!banner || !liste) return;
  const entries = Object.entries(window._envoisEnCours);
  if(!entries.length){ banner.style.display = 'none'; return; }
  banner.style.display = 'block';
  liste.innerHTML = entries.map(([id, e]) => {
    if(e.statut === 'echec'){
      return `<div style="display:flex;justify-content:space-between;align-items:center;gap:0.6rem;padding:0.3rem 0;">
        <span style="font-size:0.85rem;color:#e0584f;">${escapeHtml(e.ref||'')} — échec d'envoi</span>
        <button class="btn btn-outline retry-envoi-btn" data-id="${id}" style="font-size:0.78rem;padding:0.3rem 0.6rem;border-color:#e0584f;color:#e0584f;">Réessayer</button>
      </div>`;
    }
    return `<div style="font-size:0.85rem;color:var(--blue,#1a73c8);padding:0.3rem 0;">${escapeHtml(e.ref||'')} — ${e.statut === 'preparation' ? 'préparation…' : 'envoi en cours…'}</div>`;
  }).join('');
  liste.querySelectorAll('.retry-envoi-btn').forEach(btn => {
    btn.addEventListener('click', () => reessayerEnvoi(btn.dataset.id));
  });
}

async function lancerEnvoiEnArrierePlan(r){
  window._envoisEnCours[r.id] = { ref: r.ref, statut: 'preparation', r };
  renderEnvoiBanner();
  try{
    const prep = await preparerEnvoi(r);
    window._envoisEnCours[r.id] = { ref: r.ref, statut: 'envoi', r, ...prep };
    renderEnvoiBanner();
    await envoyerEmailsPrepares(r, prep);
    delete window._envoisEnCours[r.id];
    renderEnvoiBanner();
    await finaliserEnvoiReussi(r);
    showToast(`Compte-rendu et facture envoyés (${r.ref})`);
  }catch(e){
    console.error('Erreur envoi en arrière-plan :', e);
    const entree = window._envoisEnCours[r.id] || { ref: r.ref, r };
    entree.statut = 'echec';
    entree.erreur = e.message || 'Erreur inconnue';
    window._envoisEnCours[r.id] = entree;
    renderEnvoiBanner();
    showToast(`Échec de l'envoi (${r.ref}) — réessaie depuis le bandeau en bas`, true);
  }
}

async function reessayerEnvoi(reportId){
  const entree = window._envoisEnCours[reportId];
  if(!entree) return;
  const r = entree.r;

  if(entree.pdfBase64Cr){
    // Le PDF et la facture sont déjà prêts : on relance uniquement l'envoi réseau
    entree.statut = 'envoi';
    renderEnvoiBanner();
    try{
      await envoyerEmailsPrepares(r, entree);
      delete window._envoisEnCours[reportId];
      renderEnvoiBanner();
      await finaliserEnvoiReussi(r);
      showToast(`Compte-rendu et facture envoyés (${r.ref})`);
    }catch(e){
      console.error('Erreur reprise envoi :', e);
      entree.statut = 'echec';
      entree.erreur = e.message || 'Erreur inconnue';
      renderEnvoiBanner();
      showToast(`Toujours en échec pour ${r.ref}`, true);
    }
  } else {
    // Rien n'avait pu être préparé (ex : pas d'email) → on repart de zéro
    delete window._envoisEnCours[reportId];
    lancerEnvoiEnArrierePlan(r);
  }
}

document.getElementById('generer-facture-btn').addEventListener('click', async () => {
  if(!currentDetailReport) return;
  const r = currentDetailReport;
  const btn = document.getElementById('generer-facture-btn');
  btn.disabled = true;
  btn.textContent = 'Génération…';

  try{
    const lignes = buildFactureLignes(r);
    if(!lignes.length){
      showToast('Aucun montant à facturer sur ce compte-rendu', true);
      btn.disabled = false;
      btn.textContent = 'Générer la facture';
      return;
    }
    const sousTotal = lignes.reduce((s,l) => s + l.total, 0);

    const remiseMontant = calculerMontantRemise(r);
    const remise = remiseMontant > 0 ? { type: r['remise-type'] || 'eur', valeur: parseFloat(r['remise-valeur']) || 0, montantDeduit: remiseMontant } : null;
    const montantTotal = remise ? Math.max(0, sousTotal - remise.montantDeduit) : sousTotal;

    const { annee, sequence, numero } = await getNextFactureNumero();
    const dateEmission = todayISO();

    const doc = generateFacturePdf(r, numero, lignes, montantTotal, dateEmission, remise);
    const pdfBase64 = doc.output('datauristring').split(',')[1];

    const factureAppId = 'fact_' + Date.now();
    const { error } = await sb.from('factures').insert({
      app_id: factureAppId,
      numero, annee, sequence,
      date_emission: dateEmission,
      date_prestation: r.date || null,
      rapport_app_id: r.id,
      client_nom: r.nom || '',
      client_prenom: r.prenom || '',
      client_adresse: r.adresse || '',
      client_cp: r.cp || '',
      client_ville: r.ville || '',
      lignes: JSON.stringify(lignes),
      montant_total: montantTotal,
      mode_paiement: r['paiement-moyen'] || '',
      pdf_base64: pdfBase64
    });
    if(error) throw error;

    facturesLight.push({ app_id: factureAppId, numero, rapport_app_id: r.id, annee, sequence });
    showToast(`Facture ${numero} générée et enregistrée`);
    updateFactureButtons(r);
  }catch(e){
    console.error('Erreur génération facture :', e);
    showToast('Erreur lors de la génération de la facture', true);
  }
  btn.disabled = false;
  btn.textContent = 'Générer la facture';
});

document.getElementById('export-cr-archives-local-btn').addEventListener('click', async () => {
  const btn = document.getElementById('export-cr-archives-local-btn');
  const progressEl = document.getElementById('export-cr-archives-progress');
  const archives = reports.filter(r => r.statut === 'archivé' && !r._isDraft);
  if(!archives.length){ showToast('Aucun dossier archivé trouvé', true); return; }

  btn.disabled = true;
  btn.textContent = 'Génération en cours…';
  try{ await chargerLib('zip'); }catch(e){
    btn.disabled = false; btn.textContent = 'Télécharger tous les CR archivés (ZIP)';
    showToast('Bibliothèque ZIP indisponible (connexion ?)', true); return;
  }
  const zip = new JSZip();
  const nomsUtilises = {};
  let done = 0;

  for(const r of archives){
    progressEl.textContent = `Génération ${done + 1}/${archives.length}…`;
    try{
      await ensureFullReportLoaded(r);
      const pdfBytes = await generatePdfFor(r, 'email');
      let nomFichier = (r.ref || r.id || 'CR').replace(/[^a-zA-Z0-9_-]/g, '_');
      if(nomsUtilises[nomFichier]){
        nomsUtilises[nomFichier]++;
        nomFichier += '_' + nomsUtilises[nomFichier];
      } else {
        nomsUtilises[nomFichier] = 1;
      }
      zip.file(`${nomFichier}.pdf`, pdfBytes);
    }catch(e){
      console.error('Erreur génération CR pour export :', r.ref, e);
    }
    done++;
  }

  progressEl.textContent = 'Compression du ZIP…';
  try{
    const blob = await zip.generateAsync({ type: 'blob' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `comptes-rendus-archives-${todayISO()}.zip`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    progressEl.textContent = `${done} compte(s)-rendu(s) exporté(s) sur ${archives.length} — téléchargement lancé.`;
  }catch(e){
    console.error('Erreur création ZIP :', e);
    progressEl.textContent = 'Erreur lors de la création du ZIP (voir console).';
  }

  btn.disabled = false;
  btn.textContent = 'Télécharger tous les CR archivés (ZIP)';
});

document.getElementById('apercu-test-facture-btn').addEventListener('click', () => {
  if(!currentDetailReport) return;
  const r = currentDetailReport;
  const btn = document.getElementById('apercu-test-facture-btn');

  try{
    const lignes = buildFactureLignes(r);
    if(!lignes.length){
      showToast('Aucun montant à facturer sur ce compte-rendu', true);
      return;
    }
    const sousTotal = lignes.reduce((s,l) => s + l.total, 0);

    const remiseMontant = calculerMontantRemise(r);
    const remise = remiseMontant > 0 ? { type: r['remise-type'] || 'eur', valeur: parseFloat(r['remise-valeur']) || 0, montantDeduit: remiseMontant } : null;
    const montantTotal = remise ? Math.max(0, sousTotal - remise.montantDeduit) : sousTotal;
    const dateEmission = todayISO();

    // Numéro factice, aucune écriture en base : rien n'est consommé ni enregistré
    const doc = generateFacturePdf(r, 'APERÇU-TEST', lignes, montantTotal, dateEmission, remise);
    doc.save('apercu-test-facture.pdf');
    showToast('Aperçu généré — non enregistré, la numérotation n\'a pas bougé');
  }catch(e){
    console.error('Erreur aperçu test facture :', e);
    showToast('Erreur lors de la génération de l\'aperçu', true);
  }
});

document.getElementById('apercu-test-devis-btn').addEventListener('click', () => {
  if(!currentDetailReport) return;
  const r = currentDetailReport;

  try{
    const lignesInit = buildFactureLignes(r);
    if(!lignesInit.length){
      showToast('Aucun montant à mettre dans le devis pour ce compte-rendu', true);
      return;
    }
    const lignes = lignesInit.map(l => ({
      designation: l.description ? `${l.designation} — ${l.description}` : l.designation,
      quantite: l.quantite,
      prix_unitaire: l.prix_unitaire,
      total: l.total
    }));
    const montantTotal = lignes.reduce((s,l) => s + l.total, 0);
    const dateEmission = todayISO();

    // Numéro factice, aucune écriture en base : rien n'est consommé ni enregistré
    const doc = generateDevisPdf(r, 'APERÇU-TEST', lignes, montantTotal, dateEmission);
    doc.save('apercu-test-devis.pdf');
    showToast('Aperçu généré — non enregistré, la numérotation n\'a pas bougé');
  }catch(e){
    console.error('Erreur aperçu test devis :', e);
    showToast('Erreur lors de la génération de l\'aperçu', true);
  }
});

document.getElementById('telecharger-cr-btn').addEventListener('click', async () => {
  if(!currentDetailReport) return;
  try{
    await generatePdfFor(currentDetailReport);
  }catch(e){
    console.error('Erreur génération PDF compte-rendu :', e);
    showToast('Erreur lors de la génération du compte-rendu', true);
  }
});

document.getElementById('envoyer-cr-seul-btn').addEventListener('click', async () => {
  if(!currentDetailReport) return;
  const r = currentDetailReport;
  const emailCible = await getEmailAJour(r);
  if(!emailCible){ showToast('Email du client manquant', true); return; }

  const btn = document.getElementById('envoyer-cr-seul-btn');
  btn.disabled = true;
  btn.textContent = 'Envoi en cours…';

  try{
    const pdfBytes = await generatePdfFor(r, 'email');
    const pdfBase64Cr = arrayBufferToBase64(pdfBytes);
    const { error } = await sb.functions.invoke('send-compte-rendu', {
      body: {
        email: emailCible, nom: r.nom, prenom: r.prenom, appareil: r.appareil, ref: r.ref,
        pdf_base64: pdfBase64Cr, include_conseils: !!r['conseils-entretien']
      }
    });
    if(error) throw error;
    showToast('Compte-rendu envoyé au client');
  }catch(e){
    console.error('Erreur envoi compte-rendu :', e);
    showToast('Échec de l\'envoi : ' + (e.message || 'voir console'), true);
  }
  btn.disabled = false;
  btn.textContent = 'Envoyer le compte-rendu';
});

document.getElementById('voir-facture-btn').addEventListener('click', async () => {
  if(!currentDetailReport) return;
  const existante = facturesLight.find(f => f.rapport_app_id === currentDetailReport.id);
  if(!existante){ showToast('Facture introuvable', true); return; }
  try{
    const { data, error } = await sb.from('factures').select('pdf_base64,numero').eq('app_id', existante.app_id).single();
    if(error) throw error;
    const link = document.createElement('a');
    link.href = 'data:application/pdf;base64,' + data.pdf_base64;
    link.download = `${data.numero}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }catch(e){
    console.error('Erreur récupération facture :', e);
    showToast('Erreur lors de la récupération de la facture', true);
  }
});

function updateFactureButtons(r){
  const genBtn = document.getElementById('generer-facture-btn');
  const voirBtn = document.getElementById('voir-facture-btn');
  const envoyerBtn = document.getElementById('envoyer-facture-btn');
  const isTermine = ['Terminée','Non_reparable'].includes(r.statut);
  const existante = facturesLight.some(f => f.rapport_app_id === r.id);
  genBtn.style.display = (isTermine && !existante) ? 'inline-flex' : 'none';
  voirBtn.style.display = existante ? 'inline-flex' : 'none';
  envoyerBtn.style.display = existante ? 'inline-flex' : 'none';
}

// ==================== ÉDITEUR DE DEVIS ====================
let devisEditRows = [];
let devisModalClientContext = null; // objet client si on crée un devis depuis sa fiche, sinon null (mode CR)

function newDevisRow(prefill){
  return Object.assign({ id: 'dv' + Date.now() + Math.random().toString(36).slice(2,7), titre: '', description: '', quantite: 1, unite: 'unité', prix_unitaire: 0, remise: 0 }, prefill || {});
}

function renderDevisRows(){
  const container = document.getElementById('devis-rows');
  if(!container) return;
  container.innerHTML = devisEditRows.map(row => `
    <div class="dv-row" data-row-id="${row.id}" style="border:1px solid var(--border);border-radius:10px;padding:0.7rem;margin-bottom:0.6rem;">
      <input type="text" class="dv-row-titre" placeholder="Titre (ex : Formation utilisation four à pizza)" value="${escapeHtml(row.titre)}"
        style="width:100%;padding:0.5rem 0.6rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.85rem;box-sizing:border-box;margin-bottom:0.4rem;font-weight:600;">
      <textarea class="dv-row-description" placeholder="Description (facultatif)" rows="2"
        style="width:100%;padding:0.5rem 0.6rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.82rem;box-sizing:border-box;margin-bottom:0.4rem;font-family:inherit;resize:vertical;">${escapeHtml(row.description||'')}</textarea>
      <div style="display:grid;grid-template-columns:0.8fr 1fr 1fr 0.8fr auto;gap:0.4rem;align-items:center;">
        <input type="number" class="dv-row-qte" min="0" step="1" value="${row.quantite}" placeholder="Qté"
          style="padding:0.5rem 0.5rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.82rem;box-sizing:border-box;">
        <select class="dv-row-unite" style="padding:0.5rem 0.4rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.8rem;box-sizing:border-box;">
          ${['unité','heure','pièce','forfait','jour','m²','km'].map(u => `<option value="${u}" ${row.unite===u?'selected':''}>${u}</option>`).join('')}
        </select>
        <input type="number" class="dv-row-prix" min="0" step="0.01" value="${row.prix_unitaire}" placeholder="Prix (€)"
          style="padding:0.5rem 0.5rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.82rem;box-sizing:border-box;">
        <input type="number" class="dv-row-remise" min="0" max="100" step="1" value="${row.remise}" placeholder="Remise %"
          style="padding:0.5rem 0.5rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.82rem;box-sizing:border-box;">
        <button type="button" class="dv-row-remove btn btn-outline" style="padding:0.5rem 0.6rem;color:var(--red,#e05252);">✕</button>
      </div>
      <div class="dv-row-total-ligne" style="text-align:right;font-size:0.78rem;color:var(--text-muted);margin-top:0.35rem;">Total : ${(row.quantite*row.prix_unitaire*(1-row.remise/100)).toFixed(2)} €</div>
    </div>`).join('');

  container.querySelectorAll('.dv-row').forEach(rowEl => {
    const id = rowEl.dataset.rowId;
    const row = devisEditRows.find(r => r.id === id);
    const majLigne = () => {
      rowEl.querySelector('.dv-row-total-ligne').textContent = 'Total : ' + (row.quantite*row.prix_unitaire*(1-row.remise/100)).toFixed(2) + ' €';
    };
    rowEl.querySelector('.dv-row-titre').addEventListener('input', e => { row.titre = e.target.value; });
    rowEl.querySelector('.dv-row-description').addEventListener('input', e => { row.description = e.target.value; });
    rowEl.querySelector('.dv-row-qte').addEventListener('input', e => { row.quantite = parseFloat(e.target.value)||0; majLigne(); recalcDevisTotal(); });
    rowEl.querySelector('.dv-row-unite').addEventListener('change', e => { row.unite = e.target.value; });
    rowEl.querySelector('.dv-row-prix').addEventListener('input', e => { row.prix_unitaire = parseFloat(e.target.value)||0; majLigne(); recalcDevisTotal(); });
    rowEl.querySelector('.dv-row-remise').addEventListener('input', e => { row.remise = Math.min(100, Math.max(0, parseFloat(e.target.value)||0)); majLigne(); recalcDevisTotal(); });
    rowEl.querySelector('.dv-row-remove').addEventListener('click', () => {
      devisEditRows = devisEditRows.filter(r => r.id !== id);
      renderDevisRows();
      recalcDevisTotal();
    });
  });
  recalcDevisTotal();
}

function recalcDevisTotal(){
  const total = devisEditRows.reduce((s,r) => s + (r.quantite * r.prix_unitaire * (1 - r.remise/100)), 0);
  const el = document.getElementById('devis-total-affiche');
  if(el) el.textContent = total.toLocaleString('fr-FR', {minimumFractionDigits:2, maximumFractionDigits:2}) + ' €';
}

document.getElementById('devis-add-row-btn').addEventListener('click', () => {
  devisEditRows.push(newDevisRow());
  renderDevisRows();
});
document.getElementById('devis-modal-close').addEventListener('click', () => {
  document.getElementById('devis-modal').style.display = 'none';
});

document.getElementById('generer-devis-btn').addEventListener('click', () => {
  if(!currentDetailReport) return;
  devisModalClientContext = null;
  document.getElementById('devis-modal-subtitle').textContent = 'Pré-rempli depuis le compte-rendu — modifiez librement avant de générer.';
  const lignesInit = buildFactureLignes(currentDetailReport);
  devisEditRows = lignesInit.length
    ? lignesInit.map(l => newDevisRow({
        titre: l.designation,
        description: l.description || '',
        quantite: l.quantite, unite: 'unité', prix_unitaire: l.prix_unitaire, remise: 0
      }))
    : [newDevisRow()];
  // Acompte déjà versé (CR, sinon bon de dépôt lié) : pré-rempli, modifiable
  let acMontant = (currentDetailReport['paiement-statut'] === 'Acompte') ? (parseFloat(currentDetailReport['acompte-montant']) || 0) : 0;
  let acMode = acMontant > 0 ? (currentDetailReport['paiement-moyen'] || '') : '';
  if(!acMontant && currentDetailReport.depot_app_id){
    const dep = depots.find(x => x.app_id === currentDetailReport.depot_app_id);
    if(dep && parseFloat(dep.acompte_montant) > 0){ acMontant = parseFloat(dep.acompte_montant); acMode = dep.acompte_mode || ''; }
  }
  document.getElementById('devis-delai').value = currentDetailReport['piece-delai'] || '';
  document.getElementById('devis-acompte-regle').value = acMontant > 0 ? acMontant.toFixed(2) : '';
  document.getElementById('devis-acompte-mode').value = acMode;
  renderDevisRows();
  document.getElementById('devis-modal').style.display = 'flex';
});

function ouvrirDevisPourClient(c){
  devisModalClientContext = c;
  document.getElementById('devis-modal-subtitle').textContent = `Devis libre pour ${clientDisplayName(c)} — ajoutez vos lignes.`;
  devisEditRows = [newDevisRow()];
  document.getElementById('devis-acompte-regle').value = '';
  document.getElementById('devis-acompte-mode').value = '';
  document.getElementById('devis-delai').value = '';
  renderDevisRows();
  document.getElementById('devis-modal').style.display = 'flex';
}

function generateDevisPdf(r, numero, lignes, montantTotal, dateEmission, acompte, delai){
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit:'mm', format:'a4' });
  const W = 210, margin = 20;
  let y = 20;

  try{ doc.addImage('data:image/png;base64,' + LOGO_BASE64, 'PNG', margin, y, 26, 26); }catch(e){}
  doc.setFont('helvetica','bold'); doc.setFontSize(11); doc.setTextColor(13,27,42);
  doc.text('TECHNIK-HOME', 54, y+6);
  doc.setFont('helvetica','normal'); doc.setFontSize(8.5); doc.setTextColor(80,80,80);
  doc.text('Jonathan Waeytens — Entrepreneur Individuel (EI)', 54, y+11);
  doc.text('165 rue Emile Zola, App. 1, Bât. A — 62300 Lens', 54, y+16);
  doc.text('SIRET : 795 114 263 00036 — SIREN : 795 114 263', 54, y+21);
  doc.text('Tél : 07 59 70 54 97', 54, y+26);

  y += 34;
  doc.setDrawColor(26,115,200); doc.setLineWidth(0.8);
  doc.line(margin, y, W-margin, y);
  y += 8;

  doc.setFont('helvetica','bold'); doc.setFontSize(15); doc.setTextColor(13,27,42);
  doc.text(`DEVIS N° ${numero}`, margin, y);
  y += 6;
  const dateFr = new Date(dateEmission + 'T00:00:00').toLocaleDateString('fr-FR', {day:'numeric',month:'long',year:'numeric'});
  const dateValidite = new Date(dateEmission + 'T00:00:00');
  dateValidite.setDate(dateValidite.getDate() + 30);
  const dateValiditeFr = dateValidite.toLocaleDateString('fr-FR', {day:'numeric',month:'long',year:'numeric'});
  doc.setFont('helvetica','normal'); doc.setFontSize(9.5); doc.setTextColor(80,80,80);
  doc.text(`Date d'émission : ${dateFr}`, margin, y);
  y += 5;
  doc.text(`Devis valable jusqu'au : ${dateValiditeFr} (30 jours)`, margin, y);
  y += 9;

  const clientLignesDevis = [];
  if(r['type-client'] === 'professionnel' && r['entreprise-nom']) clientLignesDevis.push(`Entreprise : ${r['entreprise-nom']}`);
  if(r['type-client'] === 'professionnel' && r['entreprise-siret']) clientLignesDevis.push(`SIRET : ${r['entreprise-siret']}`);
  clientLignesDevis.push(`${r.adresse||''}, ${r.cp||''} ${r.ville||''}`.trim());
  if(r.tel) clientLignesDevis.push(`Tél : ${r.tel}`);
  if(r.email) clientLignesDevis.push(`Email : ${r.email}`);
  const clientBoxHeightDevis = 20 + (clientLignesDevis.length - 1) * 5;

  doc.setFillColor(245,247,250);
  doc.roundedRect(margin, y, W-margin*2, clientBoxHeightDevis, 3, 3, 'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(9); doc.setTextColor(26,115,200);
  doc.text('CLIENT', margin+4, y+6);
  doc.setFont('helvetica','normal'); doc.setTextColor(40,40,40); doc.setFontSize(9.5);
  doc.text(`${r.prenom||''} ${r.nom||''}`.trim(), margin+4, y+12);
  clientLignesDevis.forEach((ligne, i) => {
    doc.text(ligne, margin+4, y+17+i*5);
  });
  y += clientBoxHeightDevis + 8;

  doc.setFillColor(13,27,42);
  doc.rect(margin, y, W-margin*2, 8, 'F');
  doc.setFont('helvetica','bold'); doc.setFontSize(8.5); doc.setTextColor(255,255,255);
  doc.text('Désignation', margin+3, y+5.5);
  doc.text('Qté', W-margin-62, y+5.5);
  doc.text('Prix unit.', W-margin-44, y+5.5);
  doc.text('Remise', W-margin-26, y+5.5);
  doc.text('Total', W-margin-3, y+5.5, {align:'right'});
  y += 8;

  doc.setFont('helvetica','normal'); doc.setFontSize(9); doc.setTextColor(40,40,40);
  lignes.forEach((l, i) => {
    const titre = l.titre || l.designation || '';
    const titreLines = doc.splitTextToSize(titre, 85);
    const descLines = l.description ? doc.splitTextToSize(l.description, 85) : [];
    const rowHeight = Math.max(7, (titreLines.length + descLines.length) * 4.6 + 2);
    if(i % 2 === 1){ doc.setFillColor(248,249,250); doc.rect(margin, y, W-margin*2, rowHeight, 'F'); }

    doc.setFont('helvetica','bold'); doc.setFontSize(9);
    doc.text(titreLines, margin+3, y+5);
    let yDesc = y + 5 + titreLines.length * 4.6;
    if(descLines.length){
      doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(120,120,120);
      doc.text(descLines, margin+3, yDesc);
      doc.setTextColor(40,40,40); doc.setFontSize(9);
    }

    const qteUnite = `${l.quantite}${l.unite ? ' ' + l.unite : ''}`;
    const remiseTxt = l.remise ? `-${l.remise}%` : '—';
    doc.setFont('helvetica','normal');
    doc.text(qteUnite, W-margin-62, y+5);
    doc.text((l.prix_unitaire||0).toFixed(2)+' €', W-margin-44, y+5);
    doc.text(remiseTxt, W-margin-26, y+5);
    doc.setFont('helvetica','bold');
    doc.text((l.total ?? (l.quantite*l.prix_unitaire)).toFixed(2)+' €', W-margin-3, y+5, {align:'right'});
    doc.setFont('helvetica','normal');
    y += rowHeight;
  });

  y += 3;
  doc.setDrawColor(220,220,220); doc.line(margin, y, W-margin, y);
  y += 8;
  doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(13,27,42);
  doc.text('MONTANT ESTIMÉ', margin, y);
  doc.text(montantTotal.toFixed(2)+' €', W-margin-3, y, {align:'right'});
  y += 10;

  // Acompte déjà versé : le montant apparaît clairement, avec la mention « déjà réglé »
  if(acompte && acompte.montant > 0){
    const acompteRetenu = Math.min(acompte.montant, montantTotal);
    doc.setFont('helvetica','normal'); doc.setFontSize(10); doc.setTextColor(40,140,70);
    doc.text(`Acompte déjà réglé${acompte.mode ? ' (' + acompte.mode + ')' : ''}`, margin, y);
    doc.text('- ' + acompteRetenu.toFixed(2) + ' €', W-margin-3, y, {align:'right'});
    y += 7;
    doc.setFont('helvetica','bold'); doc.setFontSize(12); doc.setTextColor(13,27,42);
    doc.text('RESTE À RÉGLER', margin, y);
    doc.text(Math.max(0, montantTotal - acompteRetenu).toFixed(2) + ' €', W-margin-3, y, {align:'right'});
    y += 10;
  }

  if(delai && delai.trim()){
    doc.setFont('helvetica','bold'); doc.setFontSize(9.5); doc.setTextColor(13,27,42);
    doc.text('Délai :', margin, y);
    doc.setFont('helvetica','normal'); doc.setTextColor(40,40,40);
    const delaiLines = doc.splitTextToSize(delai.trim(), W - margin*2 - 16);
    doc.text(delaiLines, margin + 16, y);
    y += delaiLines.length * 4.6 + 6;
  }

  doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(90,90,90);
  const tvaLines = doc.splitTextToSize("TVA non applicable, articles 293 B du Code général des impôts (CGI) et 223-21 du Code des impositions sur les biens et services (CIBS)", W-margin*2);
  doc.text(tvaLines, margin, y);
  y += tvaLines.length*4 + 8;

  doc.setFont('helvetica','italic'); doc.setFontSize(8.5); doc.setTextColor(90,90,90);
  const infoLines = doc.splitTextToSize("Ce devis est une estimation et ne constitue pas une facture. Il devient définitif après acceptation écrite du client. Conditions générales de vente complètes disponibles sur technikhome.fr/cgv.html", W-margin*2);
  doc.text(infoLines, margin, y);
  y += infoLines.length*4 + 6;

  doc.setFont('helvetica','normal'); doc.setFontSize(8); doc.setTextColor(130,130,130);
  doc.text('Réparer, c\'est notre nature.', W/2, Math.max(y + 4, 285), {align:'center'});

  return doc;
}

document.getElementById('devis-generer-final-btn').addEventListener('click', async () => {
  const modeClient = !!devisModalClientContext;
  if(!modeClient && !currentDetailReport) return;
  const r = modeClient ? devisModalClientContext : currentDetailReport;
  const validRows = devisEditRows.filter(row => row.titre.trim());
  if(!validRows.length){ showToast('Ajoutez au moins une ligne au devis', true); return; }

  const btn = document.getElementById('devis-generer-final-btn');
  btn.disabled = true;
  btn.textContent = 'Génération…';

  try{
    const lignes = validRows.map(row => ({
      titre: row.titre.trim(),
      description: (row.description||'').trim(),
      quantite: row.quantite,
      unite: row.unite,
      prix_unitaire: row.prix_unitaire,
      remise: row.remise,
      total: row.quantite * row.prix_unitaire * (1 - row.remise/100)
    }));
    const montantTotal = lignes.reduce((s,l) => s + l.total, 0);
    const dateEmission = todayISO();
    // Un devis "client" (formation, etc.) est toujours un nouveau devis — pas de régénération
    // sur un numéro existant, contrairement au devis lié à un CR
    const existant = modeClient ? null : devisLight.find(d => d.rapport_app_id === r.id);

    let numero, annee, sequence, devisAppId;
    if(existant){
      numero = existant.numero; annee = existant.annee; sequence = existant.sequence; devisAppId = existant.app_id;
    } else {
      ({ annee, sequence, numero } = await getNextDevisNumero());
      devisAppId = 'devis_' + Date.now();
    }

    // Pour le mode client, on adapte les clés attendues par generateDevisPdf
    const donneesPourPdf = modeClient
      ? { nom: r.nom, prenom: r.prenom, adresse: r.adresse, cp: r.cp, ville: r.ville, 'type-client': r.type_client, 'entreprise-nom': r.entreprise_nom, 'entreprise-siret': r.entreprise_siret }
      : r;

    const acompteSaisi = parseFloat(document.getElementById('devis-acompte-regle').value) || 0;
    const acompteDevis = acompteSaisi > 0 ? { montant: acompteSaisi, mode: document.getElementById('devis-acompte-mode').value || '' } : null;
    const doc = generateDevisPdf(donneesPourPdf, numero, lignes, montantTotal, dateEmission, acompteDevis, document.getElementById('devis-delai').value);
    const pdfBase64 = doc.output('datauristring').split(',')[1];

    const devisRow = {
      app_id: devisAppId,
      numero, annee, sequence,
      date_emission: dateEmission,
      rapport_app_id: modeClient ? null : r.id,
      client_id: modeClient ? r.app_id : (r.client_id || null),
      client_nom: r.nom || '',
      client_prenom: r.prenom || '',
      client_adresse: r.adresse || '',
      client_cp: r.cp || '',
      client_ville: r.ville || '',
      lignes: JSON.stringify(lignes),
      montant_total: montantTotal,
      pdf_base64: pdfBase64,
      statut: 'genere'
    };
    if(!existant){
      devisRow.token = 'dvt_' + Date.now() + '_' + Math.random().toString(36).slice(2,10);
      devisRow.statut_client = 'en_attente';
    }

    if(existant){
      const { error } = await sb.from('devis').update(devisRow).eq('app_id', devisAppId);
      if(error) throw error;
      showToast(`Devis ${numero} régénéré avec les nouvelles données`);
    } else {
      const { error } = await sb.from('devis').insert(devisRow);
      if(error) throw error;
      if(!modeClient) devisLight.push({ app_id: devisAppId, numero, rapport_app_id: r.id, annee, sequence });
      showToast(`Devis ${numero} généré et enregistré`);
    }

    document.getElementById('devis-modal').style.display = 'none';
    if(!modeClient && r['devis-a-faire']){
      r['devis-a-faire'] = false;
      try{ await saveReportToSupabase(r); }catch(e){ console.error('Erreur retrait pense-bête devis :', e); }
    }
    if(modeClient){
      await renderClientDevisList(r);
    } else {
      updateDevisButtons(r);
    }
  }catch(e){
    console.error('Erreur génération devis :', e);
    showToast('Erreur lors de la génération du devis', true);
  }
  btn.disabled = false;
  btn.textContent = 'Générer le devis PDF';
});

document.getElementById('voir-devis-btn').addEventListener('click', async () => {
  if(!currentDetailReport) return;
  const existant = devisLight.find(d => d.rapport_app_id === currentDetailReport.id);
  if(!existant){ showToast('Devis introuvable', true); return; }
  try{
    const { data, error } = await sb.from('devis').select('pdf_base64,numero').eq('app_id', existant.app_id).single();
    if(error) throw error;
    const link = document.createElement('a');
    link.href = 'data:application/pdf;base64,' + data.pdf_base64;
    link.download = `${data.numero}.pdf`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }catch(e){
    console.error('Erreur récupération devis :', e);
    showToast('Erreur lors de la récupération du devis', true);
  }
});

// Affiche tous les numéros d'un dossier : téléphone principal (même s'il en contient plusieurs séparés par / ; , « et » « ou »)
// puis le téléphone interlocuteur, chacun avec ses boutons Appeler / Message.
function blocTelephones(tel, telInterlocuteur){
  const decouper = v => String(v || '').split(/[\/;,\n]|\s+et\s+|\s+ou\s+/i).map(x => x.trim()).filter(x => x.replace(/\D/g, '').length >= 6);
  const ligne = (num, etiquette) => {
    const n = escapeHtml(num), brut = escapeHtml(num.replace(/[^\d+]/g, ''));
    return '<div class="tel-row"><span class="tel-lab">' + etiquette + ' :</span>' +
      '<a class="tel-num" href="tel:' + brut + '">' + n + '</a><span class="tel-fill"></span>' +
      '<a class="tel-act" href="tel:' + brut + '">Appeler</a>' +
      '<a class="tel-act" href="sms:' + brut + '">Message</a></div>';
  };
  const principaux = decouper(tel), inter = decouper(telInterlocuteur);
  return principaux.map(n => ligne(n, 'Principal')).join('') + inter.map(n => ligne(n, 'Interlocuteur')).join('');
}

// Fusionne des numéros venant de plusieurs sources (sans doublon) : renvoie { principaux, inter } sous forme de texte
function fusionnerTelephones(listePrincipaux, listeInter){
  const cle = n => String(n).replace(/\D/g, '');
  const vus = new Set(), p = [], i = [];
  const ajoute = (cible, v) => String(v || '').split(/[\/;,\n]|\s+et\s+|\s+ou\s+/i).map(x => x.trim()).filter(x => cle(x).length >= 6)
    .forEach(x => { if(!vus.has(cle(x))){ vus.add(cle(x)); cible.push(x); } });
  listePrincipaux.forEach(v => ajoute(p, v));
  listeInter.forEach(v => ajoute(i, v));
  return { principaux: p.join(' / '), inter: i.join(' / ') };
}

function updateDevisButtons(r){
  const genBtn = document.getElementById('generer-devis-btn');
  const voirBtn = document.getElementById('voir-devis-btn');
  const envoyerBtn = document.getElementById('envoyer-devis-btn');
  const statutEl = document.getElementById('devis-statut-client');
  const existantDevis = devisLight.find(d => d.rapport_app_id === r.id);
  genBtn.style.display = 'inline-flex';
  genBtn.textContent = existantDevis ? 'Régénérer le devis (si le CR a changé)' : 'Générer un devis';
  voirBtn.style.display = existantDevis ? 'inline-flex' : 'none';
  envoyerBtn.style.display = existantDevis ? 'inline-flex' : 'none';

  if(existantDevis && existantDevis.statut_client === 'accepte'){
    statutEl.style.display = 'block';
    statutEl.style.background = 'rgba(63,191,111,0.12)';
    statutEl.style.border = '1px solid rgba(63,191,111,0.3)';
    statutEl.style.color = 'var(--green,#3fbf6f)';
    statutEl.innerHTML = `Devis accepté par le client${existantDevis.date_reponse_client ? ' le ' + dateFrLong(existantDevis.date_reponse_client.slice(0,10)) : ''}`;
  } else if(existantDevis && existantDevis.statut_client === 'refuse'){
    statutEl.style.display = 'block';
    statutEl.style.background = 'rgba(224,88,79,0.12)';
    statutEl.style.border = '1px solid rgba(224,88,79,0.3)';
    statutEl.style.color = 'var(--red,#e0584f)';
    statutEl.innerHTML = `Devis refusé par le client${existantDevis.date_reponse_client ? ' le ' + dateFrLong(existantDevis.date_reponse_client.slice(0,10)) : ''}${existantDevis.motif_refus ? '<br><span style="font-weight:400;">Motif : ' + escapeHtml(existantDevis.motif_refus) + '</span>' : ''}`;
  } else {
    statutEl.style.display = 'none';
  }
}

// Récupère l'email le plus à jour : celui de la fiche client si le dossier y est lié,
// sinon celui enregistré directement sur le compte-rendu (repli).
async function getEmailAJour(r){
  if(r.client_id){
    try{
      const { data, error } = await sb.from(CLIENTS_TABLE).select('email').eq('app_id', r.client_id).single();
      if(!error && data && data.email) return data.email;
    }catch(e){
      console.error('Erreur récupération email client :', e);
    }
  }
  return r.email || '';
}

document.getElementById('envoyer-facture-btn').addEventListener('click', async () => {
  if(!currentDetailReport) return;
  const r = currentDetailReport;
  const emailCible = await getEmailAJour(r);
  if(!emailCible){ showToast('Email du client manquant', true); return; }
  const existante = facturesLight.find(f => f.rapport_app_id === r.id);
  if(!existante){ showToast('Générez d\'abord la facture', true); return; }

  const btn = document.getElementById('envoyer-facture-btn');
  btn.disabled = true;
  btn.textContent = 'Envoi en cours…';

  try{
    const { data, error } = await sb.from('factures').select('pdf_base64,numero,montant_total').eq('app_id', existante.app_id).single();
    if(error) throw error;

    const { error: sendError } = await sb.functions.invoke('send-facture', {
      body: {
        email: emailCible,
        nom: r.nom,
        prenom: r.prenom,
        numero: data.numero,
        montant: data.montant_total,
        pdf_base64: data.pdf_base64
      }
    });
    if(sendError) throw sendError;
    showToast('Facture envoyée au client par email');
  }catch(e){
    console.error('Erreur envoi facture :', e);
    showToast('Échec de l\'envoi : ' + (e.message || 'voir console'), true);
  }
  btn.disabled = false;
  btn.textContent = 'Envoyer la facture';
});

document.getElementById('envoyer-devis-btn').addEventListener('click', async () => {
  if(!currentDetailReport) return;
  const r = currentDetailReport;
  const emailCible = await getEmailAJour(r);
  if(!emailCible){ showToast('Email du client manquant', true); return; }
  const existant = devisLight.find(d => d.rapport_app_id === r.id);
  if(!existant){ showToast('Générez d\'abord le devis', true); return; }

  const btn = document.getElementById('envoyer-devis-btn');
  btn.disabled = true;
  btn.textContent = 'Envoi en cours…';

  try{
    const { data, error } = await sb.from('devis').select('pdf_base64,numero,montant_total,token').eq('app_id', existant.app_id).single();
    if(error) throw error;

    const { error: sendError } = await sb.functions.invoke('send-devis', {
      body: {
        email: emailCible,
        nom: r.nom,
        prenom: r.prenom,
        numero: data.numero,
        montant: data.montant_total,
        pdf_base64: data.pdf_base64,
        token: data.token
      }
    });
    if(sendError) throw sendError;
    await sb.from('devis').update({ statut: 'envoye' }).eq('app_id', existant.app_id);
    showToast('Devis envoyé au client par email');
  }catch(e){
    console.error('Erreur envoi devis :', e);
    showToast('Échec de l\'envoi : ' + (e.message || 'voir console'), true);
  }
  btn.disabled = false;
  btn.textContent = 'Envoyer le devis';
});

document.getElementById('rendre-appareil-confirm')?.addEventListener('click', async () => {
  if(!currentDepot) return;
  const estAbandon = document.getElementById('rendre-abandon-toggle').checked;
  const aDistance = estAbandon && document.getElementById('rendre-abandon-distance').checked;
  const motif = document.getElementById('rendre-abandon-motif').value.trim();
  const canvas = document.getElementById('rendre-signature-canvas');
  const signatureDemandee = estAbandon && !aDistance;
  const signatureDataUrl = signatureDemandee ? canvas.toDataURL('image/png') : null;
  const btn = document.getElementById('rendre-appareil-confirm');
  const dateVal = document.getElementById('rendre-date').value;
  const heureVal = document.getElementById('rendre-heure').value;
  const envoyerSms = document.getElementById('rendre-sms-toggle').checked;
  btn.disabled = true; btn.textContent = 'Validation…';

  try{
    const updatePayload = estAbandon
      ? {
          statut: 'abandonne',
          date_abandon: dateVal,
          heure_abandon: heureVal,
          signature_abandon: signatureDataUrl,
          motif_abandon: motif || null,
          abandon_a_distance: aDistance
        }
      : {
          statut: 'recupere',
          date_recuperation: dateVal,
          heure_recuperation: heureVal,
          signature_recuperation: signatureDataUrl
        };

    const { error } = await sb.from(DEPOT_TABLE).update(updatePayload).eq('app_id', currentDepot.app_id);
    if(error) throw error;
    Object.assign(currentDepot, updatePayload);
    document.getElementById('rendre-appareil-modal').style.display = 'none';
    showToast(estAbandon ? 'Abandon enregistré' : 'Appareil rendu');

    // Générer et télécharger automatiquement le document signé
    try{
      if(estAbandon){
        generateAttestationAbandonPdf(currentDepot, signatureDataUrl, dateVal, heureVal, motif, aDistance);
      } else {
        generateRecuRemisePdf(currentDepot, signatureDataUrl, dateVal, heureVal);
      }
    }catch(e){
      console.error('Erreur génération document PDF :', e);
    }

    // Envoyer SMS de confirmation au client (uniquement pour une remise classique)
    if(!estAbandon && envoyerSms){
      const tel = (currentDepot.tel || '').replace(/[^\d+]/g, '');
      if(tel){
        const dateFmt = dateVal ? new Date(dateVal + 'T00:00:00').toLocaleDateString('fr-FR') : '';
        const clientName = `${currentDepot.prenom||''} ${currentDepot.nom||''}`.trim() || 'Client';
        const smsMessage = `Bonjour ${clientName}, nous confirmons la récupération de votre appareil "${currentDepot.appareil||''}" le ${dateFmt} à ${heureVal}. Merci de votre confiance ! Jonathan - Technik-Home - 07 59 70 54 97`;
        ouvrirSms(tel, smsMessage);
      }
    }

    showDepotDetail(currentDepot.app_id);
  }catch(e){
    console.error('Erreur remise appareil :', e);
    showToast('Échec de l\'enregistrement', true);
  }
  btn.disabled = false; btn.textContent = estAbandon ? 'Confirmer l\'abandon' : 'Confirmer la remise';
});

document.getElementById('depot-detail-sms-btn').addEventListener('click', () => {
  if(!currentDepot) return;
  const tel = (currentDepot.tel || '').replace(/[^\d+]/g, '');
  if(!tel){ showToast('Numéro de téléphone manquant', true); return; }
  const dateLabel = dateFrLongFromISO(currentDepot.date_depot);
  const heureLabel = currentDepot.heure_depot || '';
  const message = `Bonjour ${currentDepot.prenom||''}, je vous confirme le dépôt de votre appareil (${[currentDepot.appareil, depotMarqueDe(currentDepot)].filter(Boolean).join(' ')}) le ${dateLabel} à ${heureLabel}. ${depotAccTexte(currentDepot) ? (/^Aucun/.test(depotAccTexte(currentDepot)) ? 'Aucun accessoire remis. ' : 'Accessoires remis : ' + depotAccTexte(currentDepot) + '. ') : ''}${(parseFloat(currentDepot.acompte_montant) > 0) ? 'Acompte reçu : ' + parseFloat(currentDepot.acompte_montant).toFixed(2) + ' €' + (currentDepot.acompte_mode ? ' (' + currentDepot.acompte_mode + ')' : '') + ', qui sera déduit de la facture finale. ' : ''}Je vous recontacte dès le diagnostic effectué. Jonathan – Technik-Home.`;
  ouvrirSms(tel, message);
});

// SMS « appareil disponible » : retrait du lundi au vendredi, entre deux heures au choix
function formatHeureSms(hhmm){
  // « 09:00 » -> « 9h », « 17:30 » -> « 17h30 »
  const [hh, mm] = (hhmm || '').split(':');
  if(hh === undefined || hh === '') return '';
  const h = parseInt(hh, 10);
  return (mm && mm !== '00') ? `${h}h${mm}` : `${h}h`;
}
document.getElementById('depot-detail-dispo-btn').addEventListener('click', () => {
  if(!currentDepot) return;
  const tel = (currentDepot.tel || '').replace(/[^\d+]/g, '');
  if(!tel){ showToast('Numéro de téléphone manquant', true); return; }
  try{
    const d = localStorage.getItem('crtech_dispo_debut'), f = localStorage.getItem('crtech_dispo_fin');
    if(d) document.getElementById('depot-dispo-debut').value = d;
    if(f) document.getElementById('depot-dispo-fin').value = f;
  }catch(e){}
  document.getElementById('depot-dispo-modal').style.display = 'flex';
});
document.getElementById('depot-dispo-cancel-btn').addEventListener('click', () => {
  document.getElementById('depot-dispo-modal').style.display = 'none';
});
document.getElementById('depot-dispo-send-btn').addEventListener('click', () => {
  if(!currentDepot) return;
  const debut = document.getElementById('depot-dispo-debut').value;
  const fin = document.getElementById('depot-dispo-fin').value;
  if(!debut || !fin){ showToast('Choisis les deux heures', true); return; }
  if(debut >= fin){ showToast('L\'heure de fin doit être après l\'heure de début', true); return; }
  try{ localStorage.setItem('crtech_dispo_debut', debut); localStorage.setItem('crtech_dispo_fin', fin); }catch(e){}
  const tel = (currentDepot.tel || '').replace(/[^\d+]/g, '');
  const message = `Bonjour ${currentDepot.prenom||''}, votre appareil (${currentDepot.appareil||''}) est disponible. Vous pouvez venir le récupérer du lundi au vendredi, entre ${formatHeureSms(debut)} et ${formatHeureSms(fin)}, au 165 rue Emile Zola, 62300 Lens. Merci de me prévenir de votre passage au 07 59 70 54 97. Jonathan – Technik-Home.`;
  document.getElementById('depot-dispo-modal').style.display = 'none';
  ouvrirSms(tel, message);
});

// Extrait le texte "Problème signalé par le client" du champ description/panne combiné
function extractSavProbleme(texte){
  const m = (texte || '').match(/Problème signalé par le client\s*:\s*([\s\S]*)$/);
  return m ? m[1].trim() : '';
}

document.getElementById('depot-detail-create-cr').addEventListener('click', () => {
  if(!currentDepot) return;
  const d = currentDepot;

  const dejaCr = findLinkedReportForDepot(d);
  if(dejaCr){
    openReportOrDossier(dejaCr);
    return;
  }

  resetForm();
  clearDraft();
  document.getElementById('f-nom').value = d.nom || '';
  document.getElementById('f-prenom').value = d.prenom || '';
  document.getElementById('f-adresse').value = d.adresse || '';
  document.getElementById('f-cp').value = d.cp || '';
  document.getElementById('f-ville').value = d.ville || '';
  document.getElementById('f-tel').value = d.tel || '';
  document.getElementById('f-email').value = d.email || '';
  document.getElementById('f-type-client').value = d.type_client || 'particulier';
  document.getElementById('f-entreprise-nom').value = d.entreprise_nom || '';
  document.getElementById('f-entreprise-siret').value = d.entreprise_siret || '';
  setAppareilValue(document.getElementById('f-appareil'), document.getElementById('f-appareil-autre'), d.appareil);
  autoFillMainOeuvre(document.getElementById('f-appareil').value);
  if(depotMarqueDe(d)) document.getElementById('f-marque').value = depotMarqueDe(d);
  document.getElementById('f-panne').value = depotDescPropre(d) || '';
  window._creatingFromDepotAppId = d.app_id;
  // Acompte déjà versé à la dépose : reporté dans la facturation du CR
  if(parseFloat(d.acompte_montant) > 0){
    const sel = document.getElementById('f-paiement-statut');
    sel.value = 'Acompte';
    sel.dispatchEvent(new Event('change'));
    document.getElementById('f-acompte-montant').value = parseFloat(d.acompte_montant).toFixed(2);
    if(d.acompte_mode) document.getElementById('f-paiement-moyen').value = d.acompte_mode;
    updateResteAEncaisser();
  }

  if(d.is_sav && d.sav_parent_app_id){
    window._creatingSavParentAppId = d.sav_parent_app_id;
    window._creatingSavRaison = d.sav_raison || '';
    window._creatingSavProbleme = extractSavProbleme(d.description);
    savGarantieParDefaut();
  }

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-form').classList.add('active');
  goToStep(1);
  showToast(d.is_sav ? 'Infos pré-remplies — compte-rendu SAV lié au dossier d\'origine' : 'Infos client pré-remplies depuis le bon de dépôt');
});

// ==================== DÉPÔT : APPAREILS D'ATELIER, MARQUE, ACCESSOIRES ====================
const DEPOT_ACC_TV = ['Télécommande','Câble d\'alimentation','Pied / support','Câble HDMI'];
const DEPOT_APPAREILS_ATELIER = [
  { nom:'Téléviseur', acc:DEPOT_ACC_TV, marques:['Samsung','LG','Sony','Philips','Panasonic','Thomson','Hisense','TCL','Toshiba','Sharp'] },
  { nom:'Console de jeux', acc:['Manette','Câble d\'alimentation','Câble HDMI','Socle','Jeu / cartouche'], marques:['Sony','Microsoft','Nintendo','Sega','Valve'] },
  { nom:'Manette', acc:['Câble USB','Housse'], marques:['Sony','Microsoft','Nintendo','Razer','Hori'] },
  { nom:'Ordinateur portable', acc:['Chargeur','Souris','Sacoche'], marques:['HP','Dell','Lenovo','Asus','Acer','Apple','MSI','Toshiba'] },
  { nom:'Ordinateur fixe', acc:['Câble d\'alimentation','Clavier','Souris','Écran'], marques:['HP','Dell','Lenovo','Asus','Acer','Apple','MSI'] },
  { nom:'Écran PC', acc:['Câble d\'alimentation','Câble HDMI / DP','Pied'], marques:['Samsung','LG','Dell','Asus','Acer','BenQ','Philips','HP'] },
  { nom:'Imprimante', acc:['Câble d\'alimentation','Câble USB','Cartouches'], marques:['HP','Canon','Epson','Brother','Xerox'] },
  { nom:'Barre de son', acc:['Télécommande','Câble d\'alimentation','Caisson de basses','Câble HDMI'], marques:['Samsung','LG','Sony','Bose','JBL','Philips','Yamaha'] },
  { nom:'Chaîne Hi-Fi', acc:['Télécommande','Câble d\'alimentation','Enceintes'], marques:['Sony','Pioneer','Yamaha','Denon','Marantz','Panasonic','Philips'] },
  { nom:'Enceinte', acc:['Chargeur','Câble d\'alimentation'], marques:['JBL','Bose','Sony','Marshall','Bang & Olufsen','Philips'] },
  { nom:'Vidéoprojecteur', acc:['Télécommande','Câble d\'alimentation','Câble HDMI','Sacoche'], marques:['Epson','BenQ','Optoma','LG','Sony','Xiaomi'] },
  { nom:'Aspirateur', acc:['Câble d\'alimentation','Chargeur','Accessoires / brosses','Batterie'], marques:['Dyson','Rowenta','Miele','Bosch','Samsung','Philips','Shark'] },
  { nom:'Robot cuiseur', acc:['Câble d\'alimentation','Bol','Lames','Accessoires de base','Notice'], marques:['Thermomix','Moulinex','Magimix','Monsieur Cuisine','Kenwood','Cookeo'] },
  { nom:'Cafetière', acc:['Câble d\'alimentation','Réservoir','Porte-filtre'], marques:['Nespresso','De\'Longhi','Krups','Philips','Senseo','Siemens','Tassimo'] },
  { nom:'Autre petit électroménager', acc:['Câble d\'alimentation','Accessoires de base','Notice'], marques:['Moulinex','Rowenta','Krups','Philips','Seb','Tefal','Bosch'] },
  { nom:'Autre', acc:[], marques:['Samsung','LG','Sony','Philips','Bosch'] }
];

function depotAppareilCfg(nom){
  const n = String(nom||'').trim().toLowerCase();
  return DEPOT_APPAREILS_ATELIER.find(a => a.nom.toLowerCase() === n) || null;
}
function depotColExiste(col){ return Array.isArray(window._depotColsAll) && window._depotColsAll.indexOf(col) !== -1; }

// Quand les colonnes n'existent pas encore (SQL non lancé), marque et accessoires sont gardés en bas de la description
function depotSplitDesc(desc){
  let t = String(desc||''), marque = '', acc = null;
  t = t.replace(/(?:^|\n)Marque : ([^\n]*)/, (m, v) => { marque = v.trim(); return ''; });
  t = t.replace(/(?:^|\n)Accessoires fournis : ([^\n]*)/, (m, v) => { acc = v.trim(); return ''; });
  return { desc: t.trim(), marque, acc };
}
function depotAccObj(d){
  if(!d) return null;
  if(d.accessoires){
    try{ const o = JSON.parse(d.accessoires); if(o && typeof o === 'object') return { f: !!o.f, l: Array.isArray(o.l) ? o.l : [] }; }catch(e){}
  }
  const s = depotSplitDesc(d.description).acc;
  if(s == null) return null;
  if(/^aucun/i.test(s)) return { f:false, l:[] };
  return { f:true, l: s.split(',').map(x => x.trim()).filter(Boolean) };
}
function depotAccTexte(d){
  const o = depotAccObj(d);
  if(!o) return '';
  if(!o.f || !o.l.length) return 'Aucun accessoire fourni';
  return o.l.join(', ');
}
function depotMarqueDe(d){ return (d && d.marque) || depotSplitDesc(d && d.description).marque || ''; }
function depotDescPropre(d){ return depotSplitDesc(d && d.description).desc; }

window._depotAccTouched = false;
function depotAccMarquer(){ window._depotAccTouched = true; }

function depotAccListeCourante(){
  return [...document.querySelectorAll('#depot-acc-chips .v2-chip.on')].map(b => b.dataset.v);
}
function depotRenderAccChips(cochees){
  const box = document.getElementById('depot-acc-chips');
  if(!box) return;
  const cfg = depotAppareilCfg(document.getElementById('depot-edit-appareil').value) || depotAppareilCfg('Autre');
  const sel = cochees || depotAccListeCourante();
  box.innerHTML = cfg.acc.map(a => `<button type="button" class="v2-chip${sel.indexOf(a)!==-1?' on':''}" data-v="${escapeHtml(a)}">${escapeHtml(a)}</button>`).join('');
  box.style.display = cfg.acc.length ? '' : 'none';
}
function depotRenderMarques(){
  const cfg = depotAppareilCfg(document.getElementById('depot-edit-appareil').value) || depotAppareilCfg('Autre');
  const dl = document.getElementById('depot-marques-list');
  if(dl) dl.innerHTML = cfg.marques.map(m => `<option value="${escapeHtml(m)}"></option>`).join('');
}
function depotRenderAppChips(){
  const box = document.getElementById('depot-appareil-chips');
  if(!box) return;
  const cur = document.getElementById('depot-edit-appareil').value.trim().toLowerCase();
  box.innerHTML = DEPOT_APPAREILS_ATELIER.map(a => `<button type="button" class="v2-chip${a.nom.toLowerCase()===cur?' on':''}" data-app="${escapeHtml(a.nom)}">${escapeHtml(a.nom)}</button>`).join('');
}
function depotAccSwitchMaj(){
  const on = document.getElementById('depot-acc-switch').checked;
  document.getElementById('depot-acc-switch-txt').textContent = on ? 'Oui' : 'Non';
  document.getElementById('depot-acc-box').style.display = on ? '' : 'none';
}
// Remplit les 3 champs à l'ouverture du formulaire (d = dépôt existant, ou null pour un nouveau)
function depotChampsCharger(d){
  window._depotAccTouched = false;
  document.getElementById('depot-edit-marque').value = d ? depotMarqueDe(d) : '';
  const o = d ? depotAccObj(d) : null;
  const sw = document.getElementById('depot-acc-switch');
  sw.checked = !!(o && o.f);
  const cfg = depotAppareilCfg(document.getElementById('depot-edit-appareil').value) || depotAppareilCfg('Autre');
  const liste = o ? o.l : [];
  const connus = liste.filter(x => cfg.acc.indexOf(x) !== -1);
  const autres = liste.filter(x => cfg.acc.indexOf(x) === -1);
  document.getElementById('depot-acc-autre').value = autres.join(', ');
  depotRenderAppChips(); depotRenderMarques(); depotRenderAccChips(connus); depotAccSwitchMaj();
}
// Ajoute marque / accessoires à la ligne à enregistrer (colonnes si elles existent, sinon description)
function depotChampsLire(row, ancien){
  const marque = document.getElementById('depot-edit-marque').value.trim();
  const sw = document.getElementById('depot-acc-switch').checked;
  const connus = sw ? depotAccListeCourante() : [];
  const autres = sw ? document.getElementById('depot-acc-autre').value.split(',').map(x => x.trim()).filter(Boolean) : [];
  const liste = connus.concat(autres);
  const avait = ancien ? depotAccObj(ancien) : null;
  const ecrireAcc = !ancien || window._depotAccTouched || !!avait;
  const accJson = JSON.stringify({ f: sw && liste.length > 0, l: sw ? liste : [] });
  const accTxt = (sw && liste.length) ? liste.join(', ') : 'Aucun';
  let desc = row.description || '';
  if(depotColExiste('marque')) row.marque = marque || null;
  else if(marque) desc += (desc ? '\n' : '') + 'Marque : ' + marque;
  if(ecrireAcc){
    if(depotColExiste('accessoires')) row.accessoires = accJson;
    else desc += (desc ? '\n' : '') + 'Accessoires fournis : ' + accTxt;
  }
  row.description = desc;
  return row;
}
(function(){
  const g = id => document.getElementById(id);
  const app = g('depot-edit-appareil');
  if(!app) return;
  g('depot-appareil-chips').addEventListener('click', e => {
    const b = e.target.closest('[data-app]'); if(!b) return;
    app.value = b.dataset.app === 'Autre' ? '' : b.dataset.app;
    if(b.dataset.app === 'Autre') app.focus();
    depotAccMarquer(); depotRenderAppChips(); depotRenderMarques(); depotRenderAccChips([]);
  });
  app.addEventListener('input', () => { depotRenderAppChips(); depotRenderMarques(); depotRenderAccChips(); });
  g('depot-acc-chips').addEventListener('click', e => {
    const b = e.target.closest('.v2-chip'); if(!b) return;
    b.classList.toggle('on'); depotAccMarquer();
  });
  g('depot-acc-switch').addEventListener('change', () => { depotAccMarquer(); depotAccSwitchMaj(); });
  g('depot-acc-autre').addEventListener('input', depotAccMarquer);
})();

// ---------- Ajout/édition d'un bon de dépôt ----------
function renderDepotPhotosGrid(){
  const grid = document.getElementById('depot-photo-grid');
  grid.innerHTML = '';
  depotPhotos.forEach((src, idx) => {
    const div = document.createElement('div');
    div.className = 'photo-thumb';
    div.innerHTML = `<img src="${src}" alt="Photo ${idx+1}"><button class="remove-photo" data-idx="${idx}" aria-label="Supprimer">×</button>`;
    grid.appendChild(div);
  });
  grid.querySelectorAll('.remove-photo').forEach(btn => {
    btn.addEventListener('click', () => {
      depotPhotos.splice(parseInt(btn.dataset.idx), 1);
      renderDepotPhotosGrid();
    });
  });
  const addLabel = document.querySelector('label[for="depot-photo-input"]');
  if(addLabel){
    addLabel.style.opacity = depotPhotos.length >= MAX_DEPOT_PHOTOS ? '0.4' : '1';
    addLabel.style.pointerEvents = depotPhotos.length >= MAX_DEPOT_PHOTOS ? 'none' : 'auto';
  }
}

document.getElementById('depot-photo-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files);
  const remaining = MAX_DEPOT_PHOTOS - depotPhotos.length;
  if(remaining <= 0){
    showToast(`Limite de ${MAX_DEPOT_PHOTOS} photos atteinte`, true);
    e.target.value = '';
    return;
  }
  const toProcess = files.slice(0, remaining);
  for(const file of toProcess){
    try{
      const dataUrl = await resizeImage(file);
      depotPhotos.push(dataUrl);
    }catch(err){}
  }
  if(files.length > remaining){
    showToast(`Limite de ${MAX_DEPOT_PHOTOS} photos : seules ${remaining} ont été ajoutées`, true);
  }
  renderDepotPhotosGrid();
  e.target.value = '';
});

async function openDepotEdit(appId){
  editingDepotAppId = appId || null;

  if(appId){
    const d = depots.find(x => x.app_id === appId);
    // Indispensable : sinon l'enregistrement effacerait les photos non chargées
    await ensureDepotComplet(d);
    document.getElementById('depot-edit-title').textContent = 'Modifier le dépôt';
    document.getElementById('depot-edit-prenom').value = d.prenom || '';
    document.getElementById('depot-edit-nom').value = d.nom || '';
    document.getElementById('depot-edit-adresse').value = d.adresse || '';
    document.getElementById('depot-edit-cp').value = d.cp || '';
    document.getElementById('depot-edit-ville').value = d.ville || '';
    document.getElementById('depot-edit-tel').value = d.tel || '';
    document.getElementById('depot-edit-email').value = d.email || '';
    document.getElementById('depot-edit-appareil').value = d.appareil || '';
    document.getElementById('depot-edit-description').value = depotDescPropre(d);
    depotChampsCharger(d);
    document.getElementById('depot-edit-acompte').value = parseFloat(d.acompte_montant) > 0 ? d.acompte_montant : '';
    document.getElementById('depot-edit-acompte-mode').value = d.acompte_mode || 'Espèces';
    try{ depotPhotos = d.photos ? JSON.parse(d.photos) : []; }catch(e){ depotPhotos = []; }
  } else {
    document.getElementById('depot-edit-title').textContent = 'Nouveau dépôt';
    ['prenom','nom','adresse','cp','ville','tel','email','appareil','description'].forEach(f => {
      document.getElementById('depot-edit-' + f).value = '';
    });
    depotChampsCharger(null);
    document.getElementById('depot-edit-acompte').value = '';
    document.getElementById('depot-edit-acompte-mode').value = 'Espèces';
    depotPhotos = [];
  }
  majChampModeAcompteDepot();
  renderDepotPhotosGrid();

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-depot-edit').classList.add('active');
}

function majChampModeAcompteDepot(){
  const m = parseFloat(document.getElementById('depot-edit-acompte').value) || 0;
  document.getElementById('depot-edit-acompte-mode-field').style.display = m > 0 ? 'block' : 'none';
}
document.getElementById('depot-edit-acompte').addEventListener('input', majChampModeAcompteDepot);

document.getElementById('depot-new-btn').addEventListener('click', () => openDepotEdit(null));
document.getElementById('depot-detail-edit-btn').addEventListener('click', () => {
  if(currentDepot) openDepotEdit(currentDepot.app_id);
});

document.getElementById('depot-edit-back').addEventListener('click', () => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-depot').classList.add('active');
  document.querySelector('.tab-btn[data-view="depot"]').classList.add('active');
});

document.getElementById('depot-edit-save-btn').addEventListener('click', async () => {
  const nom = document.getElementById('depot-edit-nom').value.trim();
  const prenom = document.getElementById('depot-edit-prenom').value.trim();
  if(!nom && !prenom){ showToast('Merci de renseigner au moins le nom du client', true); return; }
  // Règle : pas de dépôt sans acompte (hors SAV), et signature du client si la colonne existe en base
  if(!editingDepotAppId && !window._depotSavParentAppId){
    if(!(parseFloat(document.getElementById('depot-edit-acompte').value) > 0)){
      showToast('Acompte obligatoire pour enregistrer un dépôt', true);
      document.getElementById('depot-edit-acompte').focus();
      return;
    }
    if(window.v2DepotSigActive && window.v2DepotSigActive() && !window.v2DepotSigHasInk()){
      showToast('Signature du client obligatoire', true);
      return;
    }
  }

  const btn = document.getElementById('depot-edit-save-btn');
  btn.disabled = true;
  btn.textContent = 'Enregistrement…';

  const row = {
    nom: nom,
    prenom: prenom,
    adresse: document.getElementById('depot-edit-adresse').value.trim(),
    cp: document.getElementById('depot-edit-cp').value.trim(),
    ville: document.getElementById('depot-edit-ville').value.trim(),
    tel: document.getElementById('depot-edit-tel').value.trim(),
    email: document.getElementById('depot-edit-email').value.trim(),
    appareil: document.getElementById('depot-edit-appareil').value.trim(),
    description: document.getElementById('depot-edit-description').value.trim(),
    photos: JSON.stringify(depotPhotos)
  };
  depotChampsLire(row, editingDepotAppId ? depots.find(x => x.app_id === editingDepotAppId) : null);
  // Acompte : colonnes envoyées seulement s'il y a un acompte (ou s'il faut l'effacer), pour ne pas dépendre de la migration SQL sinon
  const acompteSaisi = parseFloat(document.getElementById('depot-edit-acompte').value) || 0;
  const ancienDepot = editingDepotAppId ? depots.find(x => x.app_id === editingDepotAppId) : null;
  const avaitAcompte = ancienDepot && parseFloat(ancienDepot.acompte_montant) > 0;
  if(acompteSaisi > 0){
    row.acompte_montant = acompteSaisi;
    row.acompte_mode = document.getElementById('depot-edit-acompte-mode').value;
    row.acompte_date = (avaitAcompte && ancienDepot.acompte_date) ? ancienDepot.acompte_date : todayISO();
  } else if(avaitAcompte){
    row.acompte_montant = null; row.acompte_mode = null; row.acompte_date = null;
  }
  if(!editingDepotAppId && window.v2DepotSigActive && window.v2DepotSigActive() && window.v2DepotSigHasInk()){
    row.signature_depot = window.v2DepotSigData();
  }
  if(!editingDepotAppId){
    row.app_id = 'dep_' + Date.now();
    row.date_depot = todayISO();
    row.heure_depot = new Date().toTimeString().slice(0,5);
    row.statut = 'depose';
    if(window._depotSavParentAppId){
      row.is_sav = true;
      row.sav_parent_app_id = window._depotSavParentAppId;
      row.sav_raison = window._depotSavRaison || '';
      window._depotSavParentAppId = null;
      window._depotSavRaison = null;
    }
  }

  try{
    const { error } = editingDepotAppId
      ? await sb.from(DEPOT_TABLE).update(row).eq('app_id', editingDepotAppId)
      : await sb.from(DEPOT_TABLE).insert(row);
    if(error) throw error;

    // Créer ou lier le client si c'est un nouveau dépôt
    if(!editingDepotAppId){
      const depotClientInput = document.getElementById('depot-client-search');
      const preselectedId = depotClientInput && depotClientInput.dataset.selectedClientId;
      const clientId = preselectedId || await findOrCreateClient(row.nom, row.prenom, row.tel, row.email, row.adresse, row.cp, row.ville);
      if(clientId){
        await sb.from(DEPOT_TABLE).update({ client_id: clientId }).eq('app_id', row.app_id);
      }
      if(depotClientInput){ depotClientInput.value = ''; delete depotClientInput.dataset.selectedClientId; }
    }

    showToast('Bon de dépôt enregistré');
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-depot').classList.add('active');
    document.querySelector('.tab-btn[data-view="depot"]').classList.add('active');
    renderDepots();
  }catch(e){
    console.error('Erreur enregistrement dépôt :', e);
    showToast('Échec de l\'enregistrement', true);
  }
  btn.disabled = false;
  btn.textContent = 'Enregistrer le dépôt';
});

// Ajoute au « Stock pièces (commandées) » les pièces d'un devis (lignes du devis), après confirmation.
// Renvoie true si des pièces ont été ajoutées.
async function ajouterPiecesDevisAuStock(devisAppId){
  try{
    const { data, error } = await sb.from('devis').select('lignes').eq('app_id', devisAppId).single();
    if(error) throw error;
    let lignes = [];
    try{ lignes = JSON.parse(data.lignes || '[]'); }catch(e){}
    const estPiece = l => /pi[eè]ce/i.test(l.titre || '');
    const estAutre = l => /main d|d[ée]placement|livraison|diagnostic|forfait|frais|prestation/i.test(l.titre || '');
    // Les frais de livraison ne sont jamais une pièce : on les intègre au prix de la pièce
    const estLivraison = l => /livraison|port\b|exp[ée]dition/i.test((l.titre || '') + ' ' + (l.description || ''));
    const livraisonTotale = lignes.filter(estLivraison).reduce((sum, l) => sum + (parseFloat(l.total) || ((parseFloat(l.prix_unitaire) || 0) * (parseInt(l.quantite, 10) || 1))), 0);
    lignes = lignes.filter(l => !estLivraison(l));
    let pieces = lignes.filter(estPiece);
    if(!pieces.length) pieces = lignes.filter(l => !estAutre(l));
    if(!pieces.length){ showToast('Aucune pièce trouvée dans ce devis', true); return false; }
    const lignesStock = pieces.map(l => {
      const desc = (l.description || l.titre || '').trim();
      const m = desc.match(/^(.*?)\s*\(R[ée]f\.?\s*([^)]+)\)\s*$/i);
      const nom = (m ? m[1] : desc).trim() || 'Pièce détachée';
      const ref = m ? m[2].trim() : '';
      const qte = Math.max(1, parseInt(l.quantite, 10) || 1);
      const prix = parseFloat(l.total) ? (parseFloat(l.total) / qte) : (parseFloat(l.prix_unitaire) || 0);
      return { nom, ref, qte, prix };
    });
    if(livraisonTotale > 0 && lignesStock.length) lignesStock[0].prix += livraisonTotale / lignesStock[0].qte;
    const recap = lignesStock.map(p => `• ${p.nom}${p.ref ? ' (Réf. ' + p.ref + ')' : ''} — ${p.prix.toFixed(2)} € × ${p.qte}`).join('\n');
    if(!confirm(`Ajouter au stock pièces (commandées) :\n\n${recap}\n\nSi ces pièces ont déjà été ajoutées, ne confirme pas (doublon).`)) return false;
    const rows = lignesStock.map((p, i) => ({
      app_id: 'stk_' + Date.now() + '_' + i,
      nom: p.nom, ref: p.ref, quantite: p.qte,
      prix_vente: p.prix ? p.prix.toFixed(2) : '',
      garantie: '3 mois'
    }));
    const { error: errIns } = await sb.from('stock_pieces').insert(rows);
    if(errIns) throw errIns;
    showToast(`${rows.length} pièce${rows.length > 1 ? 's' : ''} ajoutée${rows.length > 1 ? 's' : ''} au stock`);
    return true;
  }catch(e){
    console.error('Erreur ajout pièces du devis au stock :', e);
    showToast('Échec de l\'ajout au stock', true);
    return false;
  }
}

// Appareils d'un RDV multi-appareils dont le compte-rendu n'a pas encore été fait
// (déduit des CR déjà présents dans le dossier, donc fiable même si l'appli a été fermée entre-temps).
function appareilsRestantsDuRdv(r, rep){
  if(!r || !r.appareils_supplementaires || !rep) return [];
  let sup = [];
  try{ sup = JSON.parse(r.appareils_supplementaires) || []; }catch(e){ return []; }
  if(!sup.length) return [];
  const tous = [{ appareil: r.appareil, marque: r.marque, modele: r.modele, panne: r.panne }, ...sup];
  const dejaFaits = rep.dossier_id
    ? reports.filter(x => !x._isDraft && x.dossier_id === rep.dossier_id)
    : [rep];
  const norm = v => (v || '').toString().toLowerCase().trim();
  const restants = tous.slice();
  const nonApparies = [];
  dejaFaits.forEach(cr => {
    const i = restants.findIndex(a =>
      norm(a.appareil) === norm(cr.appareil) ||
      norm(matchAppareilOption(a.appareil)) === norm(cr.appareil) ||
      (norm(a.modele) && norm(a.modele) === norm(cr.modele)));
    if(i >= 0) restants.splice(i, 1); else nonApparies.push(cr);
  });
  // CR dont l'appareil a été renommé : on retire quand même autant d'appareils que de CR restants
  nonApparies.forEach(() => { if(restants.length) restants.shift(); });
  return restants;
}

// Retrouve le compte-rendu lié à un RDV : d'abord via le marqueur caché ou le lien direct,
// sinon par repli (client + appareil) pour les RDV créés avant l'ajout de ce lien.
function findLinkedReport(r){
  const crLinkMatch = (r.note_technicien || '').match(/\[\[cr:([^\]]+)\]\]/);
  const linkedReportId = crLinkMatch ? crLinkMatch[1] : null;

  let rep = reports.find(rep => !rep._isDraft && (
    rep.rdv_app_id === r.app_id || (linkedReportId && rep.id === linkedReportId)
  ));
  if(rep) return rep;

  // Repli pour les RDV pose pièce / SAV créés avant l'ajout du lien direct :
  // on cherche un dossier du même client, même appareil, encore en attente de pièce.
  if(['pose_piece','sav'].includes(r.type_rdv)){
    const memeClient = rep2 => (r.client_id && rep2.client_id === r.client_id) || (r.tel && rep2.tel === r.tel);
    const memeAppareil = rep2 => (rep2.appareil || '') === (r.appareil || '');
    const candidats = reports.filter(rep2 => !rep2._isDraft && memeClient(rep2) && memeAppareil(rep2));
    rep = candidats.find(rep2 => rep2.statut === 'Attente_piece') || candidats[0];
  }
  return rep || null;
}

// Ouvre la vue simple si le dossier n'a qu'un appareil, sinon la vue à onglets
// (multi-appareils), directement sur l'onglet correspondant à ce rapport.
async function openReportOrDossier(rep){
  if(rep.dossier_id){
    const group = reports.filter(r2 => !r2._isDraft && r2.dossier_id === rep.dossier_id);
    if(group.length > 1){
      await Promise.all(group.map(r2 => ensureFullReportLoaded(r2)));
      showDossier(group);
      const idx = group.findIndex(r2 => r2.id === rep.id);
      if(idx > -1 && idx !== activeDossierTabIdx){
        activeDossierTabIdx = idx;
        renderDossierView();
      }
      return;
    }
  }
  await showDetail(rep);
}

async function showAgendaDetail(appId){
  const r = agendaRdvs.find(x => x.app_id === appId);
  if(!r) return;
  currentAgendaRdv = r;

  if(!r.vu){
    r.vu = true;
    updateAgendaBadge();
    renderAgendaList();
    sb.from(RDV_TABLE).update({ vu: true }).eq('app_id', r.app_id).then(({error}) => {
      if(error) console.error('Erreur marquage RDV vu :', error);
    });
  }

  let statutLabel = '';
  if(r.statut === 'effectue') statutLabel = '<span class="badge green">Effectué</span>';
  else if(r.statut === 'annule') statutLabel = '<span class="badge red">Annulé</span>';
  else if(r.statut === 'absent') statutLabel = '<span class="badge" style="background:rgba(224,88,79,0.2);color:#e0584f;border:1px solid #e0584f;">Client absent</span>';
  else statutLabel = '<span class="badge orange">En attente</span>';

  const TYPE_RDV_LABELS = { pose_piece: 'Pose pièce', diagnostic: 'Diagnostic', sav: 'SAV' };
  const linkedReport = findLinkedReport(r);
  currentAgendaRdv._linkedReportFound = linkedReport;
  const noteAffichee = (r.note_technicien || '').replace(/\[\[cr:[^\]]+\]\]/, '').trim();
  const telValue = (r.tel || r.tel_interlocuteur) ? blocTelephones(r.tel, r.tel_interlocuteur) : '';
  const rows = [
    ['Statut', statutLabel],
    ['Motif d\'annulation', r.statut === 'annule' ? (r.motif_annulation ? '__HTML__<span style="color:var(--red,#e0584f);">' + escapeHtml(r.motif_annulation) + '</span>' : null) : null],
    ['Confirmation email', (() => {
      const statutHtml = r.email_confirmation_envoye === true
        ? '<span style="color:var(--green,#3fbf6f);">Envoyée avec succès</span>'
        : r.email_confirmation_envoye === false
          ? '<span style="color:var(--red,#e0584f);">Échec de l\'envoi' + (r.email_confirmation_erreur ? ' — ' + escapeHtml(r.email_confirmation_erreur) : '') + '</span>'
          : '<span style="color:var(--text-muted);">Non envoyée</span>';
      return '__HTML__' + statutHtml + '<br><button type="button" id="renvoyer-confirmation-btn" class="btn btn-outline" style="font-size:0.78rem;padding:0.3rem 0.7rem;margin-top:0.4rem;">Renvoyer la confirmation</button>';
    })()],
    ['Preuve d\'absence', r.statut === 'absent' ? '__HTML__' + `
      <div style="color:var(--text-muted);font-size:0.85rem;margin-bottom:0.4rem;">${r.date_absence ? dateFrLong(r.date_absence) : ''}${r.heure_absence ? ' à ' + r.heure_absence : ''}${r.commentaire_absence ? '<br>' + escapeHtml(r.commentaire_absence) : ''}</div>
      <div id="absence-photo-zone">${r.has_photo_absence ? '<button type="button" class="btn btn-outline voir-photo-absence-btn" style="font-size:0.85rem;padding:0.4rem 0.8rem;">Voir la photo</button>' : '<span style="color:var(--text-muted);font-size:0.85rem;">Aucune photo disponible</span>'}</div>
    ` : null],
    ['Date', dateFrLong(r.date)],
    ['Créneau', RDV_SLOT_LABELS[r.creneau] || r.creneau],
    ['Type', TYPE_RDV_LABELS[r.type_rdv] || TYPE_RDV_LABELS['diagnostic']],
    ['Client', `${r.prenom || ''} ${r.nom || ''}`.trim()],
    ['Téléphone', telValue ? '__HTML__' + telValue : null],
    ['Email', r.email],
    ['Adresse', `${r.adresse || ''}${r.adresse2 ? ', ' + r.adresse2 : ''}, ${r.cp || ''} ${r.ville || ''}`],
    ['Appareils', (() => {
      let sup = [];
      if(r.appareils_supplementaires){
        try{ sup = JSON.parse(r.appareils_supplementaires) || []; }catch(e){ sup = []; }
      }
      const tous = [{ appareil: r.appareil, marque: r.marque, modele: r.modele, panne: r.panne }, ...sup];
      if(!tous[0].appareil && !sup.length) return null;
      return '__HTML__<div style="display:flex;flex-direction:column;gap:0.9rem;">' + tous.map((a, i) => {
        const sousTitre = [a.marque, a.modele].filter(Boolean).join(' ');
        return `<div>
          <div style="font-weight:600;margin-bottom:0.4rem;">Appareil ${i+1}</div>
          <div style="background:rgba(255,255,255,0.03);border:1px solid var(--border);border-radius:8px;padding:0.6rem 0.8rem;">
            <div style="font-weight:600;">${escapeHtml(a.appareil||'—')}</div>
            ${sousTitre ? `<div style="color:var(--muted,#778);font-size:0.85rem;margin-top:0.1rem;">${escapeHtml(sousTitre)}</div>` : ''}
            ${a.panne ? `<div style="color:var(--muted,#778);font-size:0.85rem;margin-top:0.3rem;">${escapeHtml(a.panne)}</div>` : ''}
          </div>
        </div>`;
      }).join('') + '</div>';
    })()],
    ['Note pour le technicien', noteAffichee],
    ['Distance depuis Lens', r.distance_km ? `${r.distance_km} km` : null],
  ];
  let html = '';
  rows.forEach(([label, value]) => {
    if(!value) return;
    const isStatut = label === 'Statut';
    const isHtml = typeof value === 'string' && value.startsWith('__HTML__');
    const displayValue = (isStatut || isHtml) ? (isHtml ? value.replace('__HTML__','') : value) : escapeHtml(String(value));
    html += `<div style="margin-bottom:0.7rem;"><div style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted,#778);">${escapeHtml(label)}</div><div>${displayValue}</div></div>`;
  });
  if(r.has_plaque_photo){
    html += `<div style="margin-bottom:0.7rem;"><div style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted,#778);">Photo de la plaque signalétique</div><div id="plaque-photo-zone" style="margin-top:0.4rem;"><button type="button" class="btn btn-outline voir-photo-plaque-btn" style="font-size:0.85rem;padding:0.4rem 0.8rem;">Voir la photo</button></div></div>`;
  }

  // Boutons Waze / Copier adresse
  const addrFull = `${r.adresse||''} ${r.cp||''} ${r.ville||''}`.trim();
  const addrCopie = `${r.adresse||''}${r.adresse2 ? ', ' + r.adresse2 : ''} ${r.cp||''} ${r.ville||''}`.trim();
  if(addrFull){
    html += '<div style="display:flex;gap:0.6rem;flex-wrap:wrap;margin-top:0.4rem;">';
    const logoWazeHtml = (_agendaConfigCache && _agendaConfigCache.logoWaze) ? `<img src="${_agendaConfigCache.logoWaze}" style="width:16px;height:16px;object-fit:contain;vertical-align:-3px;margin-right:0.3rem;">` : '';
    html += `<button class="btn btn-secondary" style="font-size:0.82rem;padding:0.35rem 0.8rem;" onclick="openWaze(decodeURIComponent('${encodeURIComponent(addrFull).replace(/'/g,'%27')}'))">${logoWazeHtml}Waze</button>`;
    html += `<button class="btn btn-outline" style="font-size:0.82rem;padding:0.35rem 0.8rem;" onclick="copyAddr(decodeURIComponent('${encodeURIComponent(addrCopie).replace(/'/g,'%27')}'))">Copier adresse</button>`;
    html += '</div>';
  }

  document.getElementById('agenda-detail-content').innerHTML = html;

  document.getElementById('renvoyer-confirmation-btn')?.addEventListener('click', async (e) => {
    const btn = e.target;
    if(!r.email){
      showToast('Aucun email renseigné pour ce client — corrige-le avant de renvoyer', true);
      return;
    }
    btn.disabled = true;
    btn.textContent = 'Envoi…';
    try{
      const { error } = await sb.functions.invoke('send-rdv-confirmation', {
        body: {
          app_id: r.app_id,
          nom: r.nom, prenom: r.prenom, email: r.email, tel: r.tel,
          date: r.date, creneau: r.creneau,
          adresse: r.adresse, cp: r.cp, ville: r.ville,
          appareil: r.appareil, panne: r.panne
        }
      });
      if(error) throw error;
      r.email_confirmation_envoye = true;
      r.email_confirmation_erreur = null;
      showToast('Confirmation renvoyée');
      showAgendaDetail(r.app_id);
    }catch(err){
      console.error('Erreur renvoi confirmation :', err);
      r.email_confirmation_envoye = false;
      r.email_confirmation_erreur = err.message || 'Erreur inconnue';
      showToast('Échec de l\'envoi — voir le détail sous "Confirmation email"', true);
      showAgendaDetail(r.app_id);
    }
  });

  document.querySelector('.voir-photo-plaque-btn')?.addEventListener('click', async (e) => {
    const btn = e.target;
    btn.disabled = true;
    btn.textContent = 'Chargement…';
    await ensureFullRdvLoaded(r);
    const zone = document.getElementById('plaque-photo-zone');
    if(zone){
      zone.innerHTML = r.plaque_photo
        ? `<img src="${r.plaque_photo}" class="zoomable-photo" style="max-width:180px;border-radius:8px;border:1px solid var(--border);cursor:pointer;">`
        : `<span style="color:var(--text-muted);font-size:0.85rem;">Aucune photo disponible</span>`;
    }
  });

  document.querySelector('.voir-photo-absence-btn')?.addEventListener('click', async (e) => {
    const btn = e.target;
    btn.disabled = true;
    btn.textContent = 'Chargement…';
    await ensureFullRdvLoaded(r);
    const zone = document.getElementById('absence-photo-zone');
    if(zone){
      zone.innerHTML = r.photo_absence
        ? `<img src="${r.photo_absence}" style="max-width:220px;border-radius:8px;display:block;">`
        : `<span style="color:var(--text-muted);font-size:0.85rem;">Aucune photo disponible</span>`;
    }
  });

  // État des boutons selon le statut actuel
  const cancelBtn = document.getElementById('agenda-detail-cancel-btn');
  const doneBtn = document.getElementById('agenda-detail-done-btn');
  cancelBtn.style.display = r.statut === 'annule' ? 'none' : 'inline-flex';
  doneBtn.style.display = 'inline-flex';
  cancelBtn.textContent = 'Annuler le RDV';
  doneBtn.textContent = r.statut === 'effectue' ? 'Annuler le statut effectué' : 'Marquer effectué';

  // Cacher "Faire le compte-rendu" si un CR existe déjà pour ce RDV, afficher "Voir le compte-rendu" à la place
  const createCrBtn = document.getElementById('agenda-detail-create-cr');
  const viewCrBtn = document.getElementById('agenda-detail-view-cr');
  const crExiste = !!linkedReport;
  createCrBtn.style.display = crExiste ? 'none' : 'inline-flex';
  viewCrBtn.style.display = crExiste ? 'inline-flex' : 'none';

  // Dossier multi-appareils interrompu : propose de reprendre les appareils dont le CR n'est pas encore fait
  const resumeCrBtn = document.getElementById('agenda-detail-resume-cr');
  if(resumeCrBtn){
    const restants = crExiste ? appareilsRestantsDuRdv(r, linkedReport) : [];
    resumeCrBtn.style.display = restants.length ? 'inline-flex' : 'none';
    resumeCrBtn.textContent = `Reprendre : ${restants.length} appareil${restants.length>1?'s':''} sans compte-rendu`;
  }

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-agenda-detail').classList.add('active');
}

document.getElementById('agenda-detail-back').addEventListener('click', () => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-agenda').classList.add('active');
  document.querySelector('.tab-btn[data-view="agenda"]').classList.add('active');
});

document.getElementById('agenda-detail-delete-btn').addEventListener('click', async () => {
  if(!currentAgendaRdv) return;
  if(!confirm('Supprimer ce rendez-vous ?')) return;
  try{
    const { error } = await sb.from(RDV_TABLE).delete().eq('app_id', currentAgendaRdv.app_id);
    if(error) throw error;
    showToast('Rendez-vous supprimé');
  }catch(e){
    console.error('Erreur suppression RDV :', e);
    showToast('Échec suppression du rendez-vous', true);
    return;
  }
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-agenda').classList.add('active');
  document.querySelector('.tab-btn[data-view="agenda"]').classList.add('active');
  renderAgenda();
});

// Mapping souple des libellés d'appareil entre le site (rdv.html) et CR-Tech
function matchAppareilOption(rawValue){
  const select = document.getElementById('f-appareil');
  if(!rawValue) return '';
  const options = Array.from(select.options).map(o => o.value).filter(v => v);
  // correspondance exacte
  if(options.includes(rawValue)) return rawValue;
  // correspondance partielle (insensible à la casse)
  const lower = rawValue.toLowerCase();
  const partial = options.find(o => o !== 'Autre' && (lower.includes(o.toLowerCase()) || o.toLowerCase().includes(lower.split(' / ')[0])));
  return partial || '';
}

// Affecte la bonne option à un select "appareil" + gère le champ texte "Autre" associé.
// Si la valeur brute ne correspond à aucune option connue, bascule sur "Autre" et
// préremplit le champ de précision avec le texte original (au lieu de le perdre).
function setAppareilValue(selectEl, autreEl, rawValue){
  if(!selectEl) return;
  if(!rawValue){
    selectEl.value = '';
    if(autreEl){ autreEl.value = ''; autreEl.style.display = 'none'; }
    return;
  }
  const matched = matchAppareilOption(rawValue);
  if(matched){
    selectEl.value = matched;
    if(autreEl){ autreEl.value = ''; autreEl.style.display = 'none'; }
  } else {
    selectEl.value = 'Autre';
    if(autreEl){ autreEl.value = rawValue; autreEl.style.display = 'block'; }
  }
}

document.getElementById('agenda-detail-view-cr').addEventListener('click', async () => {
  if(!currentAgendaRdv) return;
  const rep = currentAgendaRdv._linkedReportFound || findLinkedReport(currentAgendaRdv);
  if(!rep){ showToast('Compte-rendu introuvable', true); return; }
  await openReportOrDossier(rep);
});

document.getElementById('agenda-detail-resume-cr').addEventListener('click', () => {
  if(!currentAgendaRdv) return;
  const r = currentAgendaRdv;
  const rep = r._linkedReportFound || findLinkedReport(r);
  const restants = appareilsRestantsDuRdv(r, rep);
  if(!restants.length){ showToast('Tous les appareils ont déjà un compte-rendu'); return; }
  const dossierId = rep && rep.dossier_id ? rep.dossier_id : null;
  const nbFaits = dossierId ? reports.filter(x => !x._isDraft && x.dossier_id === dossierId).length : 1;
  const lancer = async (idx) => {
    const choisi = restants[idx];
    const reste = restants.filter((_, i2) => i2 !== idx);
    await demarrerCrDepuisRdv(r, choisi, reste, { dossierId, nbFaits });
  };
  if(restants.length === 1){ lancer(0); return; }
  const listEl = document.getElementById('choix-appareil-depart-list');
  listEl.innerHTML = restants.map((a, i) => `
    <button class="btn btn-outline choix-appareil-btn" data-idx="${i}" style="text-align:left;padding:0.7rem 0.9rem;">
      <div style="font-weight:600;">${escapeHtml(a.appareil || 'Appareil ' + (i+1))}</div>
      ${[a.marque,a.modele].filter(Boolean).length ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:0.15rem;">${escapeHtml([a.marque,a.modele].filter(Boolean).join(' '))}</div>` : ''}
      ${a.panne ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:0.15rem;">${escapeHtml(a.panne)}</div>` : ''}
    </button>`).join('');
  listEl.querySelectorAll('.choix-appareil-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      document.getElementById('choix-appareil-depart-modal').style.display = 'none';
      await lancer(parseInt(btn.dataset.idx, 10));
    });
  });
  document.getElementById('choix-appareil-depart-modal').style.display = 'flex';
});

document.getElementById('agenda-detail-create-cr').addEventListener('click', async () => {
  if(!currentAgendaRdv) return;
  const r = currentAgendaRdv;

  // Marque automatiquement le RDV comme effectué
  try{
    const { error } = await sb.from(RDV_TABLE).update({ statut: 'effectue' }).eq('app_id', r.app_id);
    if(error) throw error;
    r.statut = 'effectue';
  }catch(e){
    console.error('Erreur mise à jour statut RDV :', e);
  }

  let appareilsSup = [];
  if(r.appareils_supplementaires){
    try{ appareilsSup = JSON.parse(r.appareils_supplementaires) || []; }catch(e){}
  }

  if(appareilsSup.length){
    const tousAppareils = [{ appareil: r.appareil, marque: r.marque, modele: r.modele, panne: r.panne }, ...appareilsSup];
    const listEl = document.getElementById('choix-appareil-depart-list');
    listEl.innerHTML = tousAppareils.map((a, i) => `
      <button class="btn btn-outline choix-appareil-btn" data-idx="${i}" style="text-align:left;padding:0.7rem 0.9rem;">
        <div style="font-weight:600;">${escapeHtml(a.appareil || 'Appareil ' + (i+1))}</div>
        ${[a.marque,a.modele].filter(Boolean).length ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:0.15rem;">${escapeHtml([a.marque,a.modele].filter(Boolean).join(' '))}</div>` : ''}
        ${a.panne ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:0.15rem;">${escapeHtml(a.panne)}</div>` : ''}
      </button>
    `).join('');
    listEl.querySelectorAll('.choix-appareil-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const idx = parseInt(btn.dataset.idx, 10);
        document.getElementById('choix-appareil-depart-modal').style.display = 'none';
        const choisi = tousAppareils[idx];
        const reste = tousAppareils.filter((_, i2) => i2 !== idx);
        await demarrerCrDepuisRdv(r, choisi, reste);
      });
    });
    document.getElementById('choix-appareil-depart-modal').style.display = 'flex';
  } else {
    await demarrerCrDepuisRdv(r, { appareil: r.appareil, marque: r.marque, modele: r.modele, panne: r.panne }, []);
  }
});

document.getElementById('choix-appareil-depart-cancel').addEventListener('click', () => {
  document.getElementById('choix-appareil-depart-modal').style.display = 'none';
});

async function demarrerCrDepuisRdv(r, appareilDepart, appareilsRestants, reprise){
  resetForm();
  clearDraft();
  const dossierExistant = reprise && reprise.dossierId ? reprise.dossierId : null;
  // En reprise, le 1er CR du RDV est déjà lié : on ne le remplace pas
  window._creatingFromRdvAppId = dossierExistant ? null : r.app_id;
  if(r.is_sav && r.sav_parent_app_id){
    window._creatingSavParentAppId = r.sav_parent_app_id;
    window._creatingSavRaison = r.sav_raison || '';
    window._creatingSavProbleme = extractSavProbleme(r.panne);
    savGarantieParDefaut();
  }
  document.getElementById('f-nom').value = r.nom || '';
  document.getElementById('f-prenom').value = r.prenom || '';
  document.getElementById('f-adresse').value = r.adresse || '';
  document.getElementById('f-cp').value = r.cp || '';
  document.getElementById('f-ville').value = r.ville || '';
  document.getElementById('f-tel').value = r.tel || '';
  document.getElementById('f-email').value = r.email || '';
  document.getElementById('f-type-client').value = r.type_client || 'particulier';
  document.getElementById('f-entreprise-nom').value = r.entreprise_nom || '';
  document.getElementById('f-entreprise-siret').value = r.entreprise_siret || '';
  setAppareilValue(document.getElementById('f-appareil'), document.getElementById('f-appareil-autre'), appareilDepart.appareil);
  autoFillMainOeuvre(document.getElementById('f-appareil').value);
  document.getElementById('f-marque').value = appareilDepart.marque || '';
  document.getElementById('f-modele').value = appareilDepart.modele || '';
  document.getElementById('f-panne').value = appareilDepart.panne || '';
  if(r.plaque_photo){
    plaquePhoto = r.plaque_photo;
    renderPlaqueThumb();
  }

  window._appareilsRestants = appareilsRestants || [];
  if(window._appareilsRestants.length || dossierExistant){
    const nouveauDossierId = dossierExistant || ('dos_' + Date.now());
    window._multiAppareilsDossierId = nouveauDossierId;
    window._currentDossierAppId = nouveauDossierId;
    const dejaFaits = dossierExistant ? (reprise.nbFaits || 0) : 0;
    window._dossierMultiAppareilsTotal = dejaFaits + window._appareilsRestants.length + 1;
    window._multiAppareilsIndex = dejaFaits + 1;
    window._multiAppareilsClientInfo = {
      nom: r.nom||'', prenom: r.prenom||'', adresse: r.adresse||'', cp: r.cp||'', ville: r.ville||'',
      tel: r.tel||'', email: r.email||'', type_client: r.type_client||'particulier',
      entreprise_nom: r.entreprise_nom||'', entreprise_siret: r.entreprise_siret||'', date: r.date || todayISO()
    };
    // La ligne "dossiers" doit exister avant que le 1er CR ne référence son app_id (contrainte de clé étrangère)
    if(!dossierExistant) try{
      const { error } = await sb.from(DOSSIERS_TABLE).insert({
        app_id: nouveauDossierId,
        client_id: r.client_id || null,
        date: r.date || todayISO(),
        technicien: r.technicien || 'Jonathan'
      });
      if(error) console.error('Erreur création dossier multi-appareils :', error);
    }catch(e){ console.error('Erreur création dossier multi-appareils :', e); }
  }

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-form').classList.add('active');
  goToStep(1);
  if(dossierExistant){
    showToast(`Appareil ${window._multiAppareilsIndex}/${window._dossierMultiAppareilsTotal} — repris dans le dossier existant`);
  } else if(window._appareilsRestants.length){
    showToast(`Appareil 1/${window._dossierMultiAppareilsTotal} — saisissez le diagnostic, les suivants suivront`);
  } else {
    showToast(r.is_sav ? 'Infos pré-remplies — compte-rendu SAV lié au dossier d\'origine' : 'Infos client pré-remplies depuis le RDV');
  }
}

document.getElementById('agenda-detail-sms-arrival-btn').addEventListener('click', () => {
  if(!currentAgendaRdv) return;
  const tel = (currentAgendaRdv.tel || '').replace(/[^\d+]/g, '');
  if(!tel){ showToast('Numéro manquant', true); return; }
  showSmsArrival(tel, currentAgendaRdv.tel_interlocuteur || '');
});

document.getElementById('agenda-detail-sms-avis').addEventListener('click', () => {
  if(!currentAgendaRdv) return;
  const tel = (currentAgendaRdv.tel || '').replace(/[^\d+]/g, '');
  if(!tel){ showToast('Numéro manquant', true); return; }
  const message = (_agendaConfigCache && _agendaConfigCache.messageAvis) || "Bonjour, j'espère que votre appareil fonctionne parfaitement suite à mon intervention. Si vous êtes satisfait(e), un avis Google me ferait vraiment plaisir, cela ne prend que 30 secondes et me booste pour avoir des interventions toujours plus qualitatives. Bonne journée, Jonathan – Technik-Home https://g.page/r/CZNr2KMTWf7qEBM/review";
  ouvrirSms(tel, message);
});

document.getElementById('agenda-detail-cancel-btn').addEventListener('click', () => {
  if(!currentAgendaRdv) return;
  document.getElementById('annulation-rdv-motif').value = 'Demande annulée à la demande du client pour empêchement';
  document.getElementById('annulation-rdv-modal').style.display = 'flex';
});

document.getElementById('annulation-rdv-cancel-btn').addEventListener('click', () => {
  document.getElementById('annulation-rdv-modal').style.display = 'none';
});

document.getElementById('annulation-rdv-confirm-btn').addEventListener('click', async () => {
  if(!currentAgendaRdv) return;
  const motif = document.getElementById('annulation-rdv-motif').value.trim();
  document.getElementById('annulation-rdv-modal').style.display = 'none';
  try{
    const { error } = await sb.from(RDV_TABLE).update({ statut: 'annule', motif_annulation: motif || null }).eq('app_id', currentAgendaRdv.app_id);
    if(error) throw error;
    currentAgendaRdv.statut = 'annule';
    currentAgendaRdv.motif_annulation = motif;

    // Envoyer email d'annulation si email disponible
    if(currentAgendaRdv.email){
      try{
        await sb.functions.invoke('send-rdv-annulation', {
          body: {
            nom:      currentAgendaRdv.nom,
            prenom:   currentAgendaRdv.prenom,
            email:    currentAgendaRdv.email,
            date:     currentAgendaRdv.date,
            creneau:  currentAgendaRdv.creneau,
            appareil: currentAgendaRdv.appareil,
            motif:    motif,
          }
        });
        showToast('Rendez-vous annulé — client informé par email');
      }catch(emailErr){
        console.error('Erreur envoi email annulation :', emailErr);
        showToast('Rendez-vous annulé (email non envoyé)');
      }
    } else {
      showToast('Rendez-vous annulé');
    }

    showAgendaDetail(currentAgendaRdv.app_id);
    renderAgendaList();
  }catch(e){
    console.error('Erreur annulation RDV :', e);
    showToast('Échec de l\'annulation', true);
  }
});

// --- Client absent ---
let absentPhotoDataUrl = null;

document.getElementById('agenda-detail-absent-btn')?.addEventListener('click', () => {
  if(!currentAgendaRdv) return;
  absentPhotoDataUrl = null;
  document.getElementById('absent-photo-thumb-wrap').style.display = 'none';
  document.getElementById('absent-montant-deplacement').value = '25';
  document.getElementById('absent-commentaire').value = '';
  document.getElementById('client-absent-modal').style.display = 'flex';
});

document.getElementById('absent-photo-btn')?.addEventListener('click', () => {
  document.getElementById('absent-photo-input').click();
});

document.getElementById('absent-photo-input')?.addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if(!file) return;
  try{
    absentPhotoDataUrl = await resizeImage(file);
  }catch(err){
    const reader = new FileReader();
    reader.onload = () => { absentPhotoDataUrl = reader.result; };
    reader.readAsDataURL(file);
  }
  document.getElementById('absent-photo-thumb-img').src = absentPhotoDataUrl;
  document.getElementById('absent-photo-thumb-wrap').style.display = 'block';
  e.target.value = '';
});

document.getElementById('absent-cancel-btn')?.addEventListener('click', () => {
  document.getElementById('client-absent-modal').style.display = 'none';
});

document.getElementById('absent-apercu-btn')?.addEventListener('click', () => {
  if(!currentAgendaRdv) return;
  const r = currentAgendaRdv;
  const montantDeplacement = parseFloat(document.getElementById('absent-montant-deplacement').value) || 0;

  try{
    const faux = {
      nom: r.nom || '', prenom: r.prenom || '',
      adresse: r.adresse || '', cp: r.cp || '', ville: r.ville || '',
      'type-client': r.type_client || 'particulier',
      'entreprise-nom': r.entreprise_nom || '', 'entreprise-siret': r.entreprise_siret || ''
    };
    const lignes = [{ designation: 'Déplacement — Client absent au rendez-vous', quantite: 1, prix_unitaire: montantDeplacement, total: montantDeplacement }];
    const doc = generateFacturePdf(faux, 'APERÇU-TEST', lignes, montantDeplacement, todayISO(), null);
    doc.save('apercu-test-facture-absence.pdf');
    showToast('Aperçu généré — non enregistré, la numérotation n\'a pas bougé');
  }catch(e){
    console.error('Erreur aperçu facture absence :', e);
    showToast('Erreur lors de la génération de l\'aperçu', true);
  }
});

document.getElementById('absent-confirm-btn')?.addEventListener('click', async () => {
  if(!currentAgendaRdv) return;
  if(!absentPhotoDataUrl){ showToast('La photo de preuve est obligatoire', true); return; }

  const r = currentAgendaRdv;
  const montantDeplacement = parseFloat(document.getElementById('absent-montant-deplacement').value) || 0;
  const commentaire = document.getElementById('absent-commentaire').value.trim();
  const now = new Date();
  const dateVal = now.toISOString().slice(0,10);
  const heureVal = now.toTimeString().slice(0,5);

  const btn = document.getElementById('absent-confirm-btn');
  btn.disabled = true; btn.textContent = 'Traitement en cours…';

  try{
    // 1. Marquer le RDV comme "absent"
    const { error: rdvError } = await sb.from(RDV_TABLE).update({
      statut: 'absent',
      photo_absence: absentPhotoDataUrl,
      date_absence: dateVal,
      heure_absence: heureVal,
      commentaire_absence: commentaire || null
    }).eq('app_id', r.app_id);
    if(rdvError) throw rdvError;
    Object.assign(r, { statut: 'absent', photo_absence: absentPhotoDataUrl, date_absence: dateVal, heure_absence: heureVal, commentaire_absence: commentaire });

    // 2. Créer un dossier minimal pour tracer l'intervention et pouvoir facturer le déplacement
    const newReportId = 'r_' + Date.now();
    const newReport = {
      id: newReportId,
      ref: generateRef(),
      date: r.date || dateVal,
      heure: r.creneau === 'matin' ? '10:00' : '14:00',
      technicien: r.technicien || 'Jonathan',
      nom: r.nom || '', prenom: r.prenom || '',
      adresse: r.adresse || '', adresse2: r.adresse2 || '', cp: r.cp || '', ville: r.ville || '',
      tel: r.tel || '', 'tel-interlocuteur': r.tel_interlocuteur || '', email: r.email || '',
      'type-client': r.type_client || 'particulier',
      'entreprise-nom': r.entreprise_nom || '', 'entreprise-siret': r.entreprise_siret || '',
      appareil: r.appareil || '', marque: r.marque || '', modele: r.modele || '',
      panne: `Client absent lors du rendez-vous du ${dateVal} (${RDV_SLOT_LABELS[r.creneau]||r.creneau||''}).${commentaire ? ' ' + commentaire : ''}`,
      diagnostic: 'Client absent au moment du rendez-vous — déplacement effectué, intervention non réalisée.',
      statut: 'Terminée',
      'cout-mo': '0', 'cout-pieces': '0', 'cout-deplacement': String(montantDeplacement),
      'cout-total': String(montantDeplacement),
      'paiement-statut': 'Non_paye', 'reste-encaisser': String(montantDeplacement),
      rdv_app_id: r.app_id,
      photos: [absentPhotoDataUrl]
    };

    const row = reportToRow(newReport);
    const { error: insertError } = await sb.from(TABLE).insert(row);
    if(insertError) throw insertError;
    reports.push(newReport);

    // 3. Générer la facture (déplacement uniquement, désignation explicite)
    const lignes = [{ designation: 'Déplacement — Client absent au rendez-vous', quantite: 1, prix_unitaire: montantDeplacement, total: montantDeplacement }];
    const { annee, sequence, numero } = await getNextFactureNumero();
    const dateEmission = todayISO();
    const doc = generateFacturePdf(newReport, numero, lignes, montantDeplacement, dateEmission, null);
    const pdfBase64 = doc.output('datauristring').split(',')[1];
    const factureAppId = 'fact_' + Date.now();

    const { error: factError } = await sb.from('factures').insert({
      app_id: factureAppId, numero, annee, sequence,
      date_emission: dateEmission, date_prestation: newReport.date,
      rapport_app_id: newReportId,
      client_nom: newReport.nom, client_prenom: newReport.prenom,
      client_adresse: newReport.adresse, client_cp: newReport.cp, client_ville: newReport.ville,
      lignes: JSON.stringify(lignes), montant_total: montantDeplacement,
      pdf_base64: pdfBase64
    });
    if(factError) throw factError;
    facturesLight.push({ app_id: factureAppId, numero, rapport_app_id: newReportId, annee, sequence });
    newReport['facture-creee'] = true;
    await saveReportToSupabase(newReport);

    // 4. Envoyer la facture par email si possible
    const emailCible = await getEmailAJour(newReport);
    if(emailCible){
      try{
        await sb.functions.invoke('send-facture', {
          body: { email: emailCible, nom: newReport.nom, prenom: newReport.prenom, numero, montant: montantDeplacement, pdf_base64: pdfBase64 }
        });
        showToast('Client marqué absent — facture de déplacement envoyée');
      }catch(sendErr){
        console.error('Erreur envoi facture absence :', sendErr);
        showToast('Absence enregistrée, mais échec de l\'envoi de la facture', true);
      }
    } else {
      showToast('Absence enregistrée — email du client manquant, facture non envoyée', true);
    }

    document.getElementById('client-absent-modal').style.display = 'none';
    showAgendaDetail(r.app_id);
  }catch(e){
    console.error('Erreur traitement client absent :', e);
    showToast('Échec de l\'enregistrement : ' + (e.message || 'voir console'), true);
  }
  btn.disabled = false; btn.textContent = 'Confirmer et facturer';
});

document.getElementById('agenda-detail-done-btn').addEventListener('click', async () => {
  if(!currentAgendaRdv) return;
  const isCurrentlyDone = currentAgendaRdv.statut === 'effectue';
  const nouveauStatut = isCurrentlyDone ? 'en_attente' : 'effectue';
  try{
    const { error } = await sb.from(RDV_TABLE).update({ statut: nouveauStatut }).eq('app_id', currentAgendaRdv.app_id);
    if(error) throw error;
    currentAgendaRdv.statut = nouveauStatut;
    showToast(isCurrentlyDone ? 'Statut "effectué" annulé' : 'Rendez-vous marqué comme effectué');
    showAgendaDetail(currentAgendaRdv.app_id);
  }catch(e){
    console.error('Erreur mise à jour RDV :', e);
    showToast('Échec de la mise à jour', true);
  }
});

// ---------- Nouveau RDV (ajout manuel, ex: appel téléphonique) ----------
// Poids d'un RDV dans les quotas : 1 par appareil + 1 si « intervention longue » (compte pour 2)
// Quota saisi dans les réglages : 0 est une valeur valide (créneau fermé)
function quotaSaisi(id, defaut){
  const v = parseInt(document.getElementById(id).value, 10);
  return Number.isNaN(v) ? defaut : Math.max(0, v);
}

function poidsRdv(r){
  let n = 1;
  if(r && r.appareils_supplementaires){
    try{ const sup = JSON.parse(r.appareils_supplementaires); if(Array.isArray(sup)) n += sup.length; }catch(e){}
  }
  if(r && r.intervention_longue) n += 1;
  return n;
}
function sommePoidsRdv(liste){ return (liste || []).reduce((t, r) => t + poidsRdv(r), 0); }

let newrdvAppareilsSup = [];

function newAppareilSupRow(prefill){
  return Object.assign({ id: 'as' + Date.now() + Math.random().toString(36).slice(2,7), appareil: '', appareilAutre: '', marque: '', modele: '', panne: '' }, prefill || {});
}

function renderNewrdvAppareilsSupRows(){
  const container = document.getElementById('newrdv-appareils-sup-rows');
  const appareilOptions = document.getElementById('f-appareil').innerHTML;
  container.innerHTML = newrdvAppareilsSup.map((row, i) => `
    <div style="background:rgba(255,255,255,0.03);border:1px solid var(--border);border-radius:10px;padding:0.8rem;margin-bottom:0.8rem;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem;">
        <strong style="font-size:0.85rem;color:var(--orange);">Appareil ${i+2}</strong>
        <span class="as-remove-btn" data-id="${row.id}" style="cursor:pointer;color:var(--text-muted);font-size:0.85rem;">Retirer</span>
      </div>
      <div class="field" style="margin-bottom:0.6rem;">
        <label>Appareil</label>
        <select class="as-appareil" data-id="${row.id}">${appareilOptions}</select>
        <input type="text" class="as-appareil-autre" data-id="${row.id}" value="${escapeHtml(row.appareilAutre||'')}" placeholder="Précisez l'appareil" style="display:${row.appareil==='Autre'?'block':'none'};width:100%;padding:0.6rem 0.8rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);box-sizing:border-box;margin-top:0.5rem;">
      </div>
      <div class="grid" style="margin-bottom:0.6rem;">
        <div class="field">
          <label>Marque</label>
          <input type="text" class="as-marque" data-id="${row.id}" value="${escapeHtml(row.marque)}" placeholder="ex : Bosch">
        </div>
        <div class="field">
          <label>Modèle</label>
          <input type="text" class="as-modele" data-id="${row.id}" value="${escapeHtml(row.modele)}" placeholder="ex : WAT28440FF">
        </div>
      </div>
      <div class="field">
        <label>Panne décrite</label>
        <textarea class="as-panne" data-id="${row.id}" rows="2">${escapeHtml(row.panne)}</textarea>
      </div>
    </div>
  `).join('');

  container.querySelectorAll('.as-appareil').forEach(el => {
    const row = newrdvAppareilsSup.find(r => r.id === el.dataset.id);
    if(row){
      const autreInput = container.querySelector(`.as-appareil-autre[data-id="${row.id}"]`);
      const matched = matchAppareilOption(row.appareil);
      if(matched){
        el.value = matched;
      } else if(row.appareil) {
        el.value = 'Autre';
        row.appareilAutre = row.appareilAutre || row.appareil;
        row.appareil = 'Autre';
        if(autreInput){ autreInput.value = row.appareilAutre; autreInput.style.display = 'block'; }
      }
    }
    el.addEventListener('change', () => {
      row.appareil = el.value;
      const autreInput = container.querySelector(`.as-appareil-autre[data-id="${row.id}"]`);
      if(autreInput) autreInput.style.display = el.value === 'Autre' ? 'block' : 'none';
    });
  });
  container.querySelectorAll('.as-appareil-autre').forEach(el => {
    const row = newrdvAppareilsSup.find(r => r.id === el.dataset.id);
    el.addEventListener('input', () => { row.appareilAutre = el.value; });
  });
  container.querySelectorAll('.as-marque').forEach(el => {
    attachTextSuggestions(el, MARQUES_SUGGEREES);
    el.addEventListener('input', () => {
      const row = newrdvAppareilsSup.find(r => r.id === el.dataset.id);
      if(row) row.marque = el.value;
    });
  });
  container.querySelectorAll('.as-modele').forEach(el => {
    el.addEventListener('input', () => {
      const row = newrdvAppareilsSup.find(r => r.id === el.dataset.id);
      if(row) row.modele = el.value;
    });
  });
  container.querySelectorAll('.as-panne').forEach(el => {
    el.addEventListener('input', () => {
      const row = newrdvAppareilsSup.find(r => r.id === el.dataset.id);
      if(row) row.panne = el.value;
    });
  });
  container.querySelectorAll('.as-remove-btn').forEach(el => {
    el.addEventListener('click', () => {
      newrdvAppareilsSup = newrdvAppareilsSup.filter(r => r.id !== el.dataset.id);
      renderNewrdvAppareilsSupRows();
    });
  });
}

document.getElementById('newrdv-add-appareil-btn').addEventListener('click', () => {
  newrdvAppareilsSup.push(newAppareilSupRow());
  renderNewrdvAppareilsSupRows();
});

function populateNewRdvAppareilOptions(){
  const sourceSelect = document.getElementById('f-appareil');
  const targetSelect = document.getElementById('newrdv-appareil');
  if(targetSelect.options.length > 0) return; // déjà rempli
  targetSelect.innerHTML = sourceSelect.innerHTML;
}

let editingRdvAppId = null;
let editingRdvOriginal = null;

// Distance à vol d'oiseau (Haversine) entre deux points quelconques
function haversineKm(lat1, lon1, lat2, lon2){
  const R = 6371, dLat = (lat2-lat1)*Math.PI/180, dLon = (lon2-lon1)*Math.PI/180;
  const a = Math.sin(dLat/2)**2 + Math.cos(lat1*Math.PI/180)*Math.cos(lat2*Math.PI/180)*Math.sin(dLon/2)**2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a));
}

// Récupère la position GPS actuelle, avec repli sur l'adresse de Lens si refusée/indisponible
function getStartPosition(){
  return new Promise((resolve) => {
    if(!navigator.geolocation){ resolve({ ...LENS_COORDS, source: 'lens' }); return; }
    navigator.geolocation.getCurrentPosition(
      (pos) => resolve({ lat: pos.coords.latitude, lon: pos.coords.longitude, source: 'gps' }),
      () => resolve({ ...LENS_COORDS, source: 'lens' }),
      { timeout: 6000, maximumAge: 60000 }
    );
  });
}

// Construit un ordre "plus proche voisin" : à chaque étape, on prend le RDV restant
// le plus proche du dernier point atteint (position de départ, puis RDV précédent, etc.)
function nearestNeighborOrder(list, startLat, startLon){
  const remaining = [...list];
  const ordered = [];
  let curLat = startLat, curLon = startLon;
  while(remaining.length){
    let bestIdx = 0, bestDist = Infinity;
    remaining.forEach((r, i) => {
      if(r.lat_rdv == null || r.lon_rdv == null) return;
      const d = haversineKm(curLat, curLon, r.lat_rdv, r.lon_rdv);
      if(d < bestDist){ bestDist = d; bestIdx = i; }
    });
    const next = remaining.splice(bestIdx, 1)[0];
    next._legDistanceKm = isFinite(bestDist) ? parseFloat(bestDist.toFixed(1)) : null;
    ordered.push(next);
    if(next.lat_rdv != null && next.lon_rdv != null){ curLat = next.lat_rdv; curLon = next.lon_rdv; }
  }
  return ordered;
}

let carteJourMap = null;
let carteJourMarkers = [];
let carteJourMaPositionMarker = null;

document.getElementById('agenda-carte-btn').addEventListener('click', async () => {
  const iso = dateToLocalISO(getDisplayDate(agendaDayOffset));
  const dayRdvs = agendaRdvs.filter(r => r.date === iso && r.statut !== 'annule');

  if(!dayRdvs.length){
    showToast('Aucun RDV ce jour-là', true);
    return;
  }

  const btn = document.getElementById('agenda-carte-btn');
  btn.disabled = true; btn.textContent = 'Chargement…';

  // Géocoder les RDV qui n'ont pas encore de coordonnées enregistrées (même logique que la Tournée)
  for(const r of dayRdvs){
    if((r.lat_rdv == null || r.lon_rdv == null) && r.cp && r.ville){
      try{
        const q = [separerComplementAdresse(r.adresse).rue, r.cp, r.ville].filter(Boolean).join(' ');
        const res = await fetch(`https://data.geopf.fr/geocodage/completion/?text=${encodeURIComponent(q)}&maximumResponses=1&terr=METROPOLE`);
        const data = await res.json();
        const point = data.results && data.results[0];
        const latC = point ? parseFloat(point.y) : null;
        const lonC = point ? parseFloat(point.x) : null;
        const dansMetropole = latC != null && lonC != null && latC >= 41 && latC <= 51.5 && lonC >= -5.5 && lonC <= 9.7;
        if(dansMetropole){
          r.lat_rdv = latC;
          r.lon_rdv = lonC;
          await sb.from(RDV_TABLE).update({ lat_rdv: r.lat_rdv, lon_rdv: r.lon_rdv }).eq('app_id', r.app_id);
        }
      }catch(e){}
    }
  }

  btn.disabled = false; btn.textContent = 'Carte';

  const dayLabel = getDisplayDate(agendaDayOffset).toLocaleDateString('fr-FR', { weekday:'long', day:'numeric', month:'long' });
  document.getElementById('carte-jour-titre').textContent = `Interventions du ${dayLabel}`;
  document.getElementById('carte-jour-modal').style.display = 'flex';

  setTimeout(() => renderCarteJour(dayRdvs), 50);
});

async function renderCarteJour(dayRdvs){
  const container = document.getElementById('carte-jour-map');
  try{ await chargerLib('carte'); }catch(e){ showToast('Carte indisponible (connexion ?)', true); return; }
  if(typeof L === 'undefined') return;

  if(!carteJourMap){
    carteJourMap = L.map(container, { attributionControl: false }).setView([LENS_COORDS.lat, LENS_COORDS.lon], 11);
    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', { maxZoom: 18 }).addTo(carteJourMap);
  } else {
    carteJourMap.invalidateSize();
  }

  carteJourMarkers.forEach(m => carteJourMap.removeLayer(m));
  carteJourMarkers = [];

  // Position actuelle (si l'utilisateur autorise la géolocalisation)
  if(navigator.geolocation){
    navigator.geolocation.getCurrentPosition((pos) => {
      if(!carteJourMap) return;
      const { latitude, longitude } = pos.coords;
      if(carteJourMaPositionMarker) carteJourMap.removeLayer(carteJourMaPositionMarker);
      const monIcon = L.divIcon({
        className: '',
        html: `<div style="position:relative;width:20px;height:20px;">
          <div style="position:absolute;inset:0;background:rgba(26,115,200,0.35);border-radius:50%;animation:pulseMaPosition 2s infinite;"></div>
          <div style="position:absolute;top:4px;left:4px;width:12px;height:12px;background:#1a73c8;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.5);"></div>
        </div>`,
        iconSize: [20,20],
        iconAnchor: [10,10]
      });
      carteJourMaPositionMarker = L.marker([latitude, longitude], { icon: monIcon, zIndexOffset: 1000 }).addTo(carteJourMap);
      carteJourMaPositionMarker.bindTooltip('Vous êtes ici', { direction: 'top', offset: [0,-10] });
    }, (err) => {
      console.warn('Géolocalisation indisponible :', err.message);
    }, { enableHighAccuracy: true, timeout: 8000 });
  }

  const geoloc = dayRdvs.filter(r => r.lat_rdv != null && r.lon_rdv != null);
  const sansCoord = dayRdvs.length - geoloc.length;

  geoloc.forEach(r => {
    const estEffectue = r.statut === 'effectue';
    const couleur = estEffectue ? '#3fbf6f' : (r.creneau === 'matin' ? '#1a73c8' : '#f5a623');
    const icon = L.divIcon({
      className: '',
      html: `<div style="background:${couleur};width:16px;height:16px;border-radius:50%;border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,0.5);"></div>`,
      iconSize: [16,16],
      iconAnchor: [8,8]
    });
    const marker = L.marker([r.lat_rdv, r.lon_rdv], { icon }).addTo(carteJourMap);
    const heure = RDV_SLOT_LABELS[r.creneau] || r.creneau || '';
    const nomClient = escapeHtml([r.prenom,r.nom].filter(Boolean).join(' ')||'—');
    const villeAffichee = escapeHtml(r.ville||'');
    const appareilAffiche = escapeHtml(r.appareil||'');

    // Survol (ordinateur) : mêmes infos complètes que la bulle au tap sur mobile
    marker.bindTooltip(`
      <strong>${nomClient}</strong><br>
      ${escapeHtml(heure)}<br>
      ${appareilAffiche}<br>
      ${escapeHtml(r.adresse||'')}${villeAffichee ? ', ' + villeAffichee : ''}
    `, { direction: 'top', offset: [0,-10], opacity: 0.95 });

    // Clic / tap (fonctionne pareil sur mobile) : mêmes infos + bouton pour ouvrir la fiche
    const popupId = 'carte-popup-' + r.app_id;
    marker.bindPopup(`
      <strong>${nomClient}</strong><br>
      ${escapeHtml(heure)}<br>
      ${appareilAffiche}<br>
      ${escapeHtml(r.adresse||'')}${villeAffichee ? ', ' + villeAffichee : ''}
      <br><button id="${popupId}" style="margin-top:0.4rem;background:var(--orange);color:#0d1b2a;border:none;border-radius:6px;padding:0.35rem 0.7rem;font-weight:600;font-size:0.82rem;cursor:pointer;">Voir la fiche →</button>
    `);
    marker.on('popupopen', () => {
      document.getElementById(popupId)?.addEventListener('click', () => {
        document.getElementById('carte-jour-modal').style.display = 'none';
        showAgendaDetail(r.app_id);
      });
    });
    carteJourMarkers.push(marker);
  });

  if(geoloc.length){
    const bounds = L.latLngBounds(geoloc.map(r => [r.lat_rdv, r.lon_rdv]));
    carteJourMap.fitBounds(bounds, { padding: [30,30], maxZoom: 14 });
  }

  const infoEl = document.getElementById('carte-jour-info');
  infoEl.textContent = sansCoord > 0
    ? `${geoloc.length} RDV localisé(s) sur la carte — ${sansCoord} sans adresse géolocalisable.`
    : `${geoloc.length} RDV localisé(s) sur la carte.`;
}

document.getElementById('carte-jour-close-btn').addEventListener('click', () => {
  document.getElementById('carte-jour-modal').style.display = 'none';
});
document.getElementById('carte-jour-modal').addEventListener('click', (e) => {
  if(e.target.id === 'carte-jour-modal') e.target.style.display = 'none';
});

document.getElementById('agenda-optimize-btn').addEventListener('click', async () => {
  const iso = dateToLocalISO(getDisplayDate(agendaDayOffset));
  const dayRdvs = agendaRdvs.filter(r => r.date === iso && r.statut !== 'annule' && r.statut !== 'effectue');

  if(dayRdvs.length < 2){
    showToast('Pas assez de RDV pour optimiser', true);
    return;
  }

  const btn = document.getElementById('agenda-optimize-btn');
  btn.disabled = true; btn.textContent = 'Calcul…';

  // Géocoder les RDV qui n'ont pas encore de coordonnées enregistrées
  for(const r of dayRdvs){
    if((r.lat_rdv == null || r.lon_rdv == null) && r.cp && r.ville){
      try{
        const q = [separerComplementAdresse(r.adresse).rue, r.cp, r.ville].filter(Boolean).join(' ');
        const res = await fetch(`https://data.geopf.fr/geocodage/completion/?text=${encodeURIComponent(q)}&maximumResponses=1&terr=METROPOLE`);
        const data = await res.json();
        const point = data.results && data.results[0];
        const latC = point ? parseFloat(point.y) : null;
        const lonC = point ? parseFloat(point.x) : null;
        const dansMetropole = latC != null && lonC != null && latC >= 41 && latC <= 51.5 && lonC >= -5.5 && lonC <= 9.7;
        if(dansMetropole){
          r.lat_rdv = latC;
          r.lon_rdv = lonC;
          await sb.from(RDV_TABLE).update({ lat_rdv: r.lat_rdv, lon_rdv: r.lon_rdv }).eq('app_id', r.app_id);
        }
      }catch(e){}
    }
  }

  // Position de départ : GPS actuel, ou Lens si refusé/indisponible
  const start = await getStartPosition();

  btn.disabled = false; btn.textContent = 'Tournée';

  const matinRdvs = dayRdvs.filter(r => r.creneau === 'matin');
  const amRdvs    = dayRdvs.filter(r => r.creneau !== 'matin');

  const sortedMatin = nearestNeighborOrder(matinRdvs, start.lat, start.lon);
  const sortedAM = nearestNeighborOrder(amRdvs, start.lat, start.lon);

  function renderSection(label, list){
    if(!list.length) return '';
    const rows = list.map((r,i) => {
      const legLabel = i === 0
        ? (start.source === 'gps' ? 'Depuis votre position' : 'Depuis Lens')
        : 'Depuis l\'étape précédente';
      return `
      <div style="display:flex;align-items:center;gap:0.7rem;padding:0.6rem 0;border-bottom:1px solid var(--border);">
        <div style="font-size:1.2rem;font-weight:700;color:var(--orange);min-width:24px;">${i+1}</div>
        <div style="flex:1;">
          <div style="font-weight:600;">${escapeHtml([r.prenom,r.nom].filter(Boolean).join(' ')||'—')}</div>
          <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(r.adresse||'')}${r.ville?' · '+escapeHtml(r.ville):''}</div>
          <div style="font-size:0.72rem;color:var(--text-muted);">${legLabel}</div>
        </div>
        <div style="font-size:0.82rem;color:var(--blue);font-weight:600;">${r._legDistanceKm != null ? r._legDistanceKm+' km' : '?'}</div>
      </div>`;
    }).join('');
    return `<div style="font-size:0.78rem;font-weight:700;letter-spacing:0.07em;text-transform:uppercase;color:var(--blue);margin:0.8rem 0 0.3rem;">${label}</div>${rows}`;
  }

  const params = _agendaConfigCache || { matinDebut:'08:00', matinFin:'12:00', amDebut:'12:00', amFin:'18:00' };
  const orderHtml =
    renderSection(`Matin · ${params.matinDebut}–${params.matinFin}`, sortedMatin) +
    renderSection(`Après-midi · ${params.amDebut}–${params.amFin}`, sortedAM);

  // Afficher dans une modale simple
  let modal = document.getElementById('tournee-modal');
  if(!modal){
    modal = document.createElement('div');
    modal.id = 'tournee-modal';
    modal.style.cssText = 'display:none;position:fixed;inset:0;background:rgba(0,0,0,0.75);z-index:10000;align-items:center;justify-content:center;padding:1.2rem;';
    modal.innerHTML = `<div style="background:var(--card-bg);border-radius:16px;padding:1.5rem;max-width:440px;width:100%;max-height:85vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,0.5);">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1rem;">
        <h3 style="margin:0;color:var(--orange);">Ordre de tournée</h3>
        <button id="tournee-modal-close" class="btn btn-outline" style="padding:0.3rem 0.7rem;">✕</button>
      </div>
      <p style="font-size:0.82rem;color:var(--text-muted);margin:0 0 0.8rem;">Chaque étape enchaîne sur la plus proche de la précédente.</p>
      <div id="tournee-modal-content"></div>
    </div>`;
    document.body.appendChild(modal);
    document.getElementById('tournee-modal-close').addEventListener('click', () => { modal.style.display = 'none'; });
  }
  document.getElementById('tournee-modal-content').innerHTML = orderHtml;
  modal.style.display = 'flex';

  // Bouton "Appliquer cet ordre à l'agenda"
  window._tourneeApplyData = { sortedMatin, sortedAM };
  let applyBtn = document.getElementById('tournee-apply-btn');
  if(!applyBtn){
    applyBtn = document.createElement('button');
    applyBtn.id = 'tournee-apply-btn';
    applyBtn.className = 'btn btn-primary';
    applyBtn.style.cssText = 'width:100%;margin-top:1rem;';
    document.getElementById('tournee-modal-content').insertAdjacentElement('afterend', applyBtn);
  }
  applyBtn.textContent = 'Appliquer cet ordre à l\'agenda';
  applyBtn.disabled = false;
  applyBtn.onclick = async () => {
    applyBtn.disabled = true;
    applyBtn.textContent = 'Application…';
    const { sortedMatin, sortedAM } = window._tourneeApplyData;
    try{
      const updates = [];
      sortedMatin.forEach((r,i) => updates.push({ app_id: r.app_id, ordre_tournee: i+1 }));
      sortedAM.forEach((r,i) => updates.push({ app_id: r.app_id, ordre_tournee: i+1 }));
      for(const u of updates){
        await sb.from(RDV_TABLE).update({ ordre_tournee: u.ordre_tournee }).eq('app_id', u.app_id);
        const local = agendaRdvs.find(r => r.app_id === u.app_id);
        if(local) local.ordre_tournee = u.ordre_tournee;
      }
      renderAgendaList();
      modal.style.display = 'none';
      showToast('Ordre appliqué à l\'agenda');
    }catch(e){
      showToast('Erreur lors de l\'application', true);
    }
    applyBtn.disabled = false;
    applyBtn.textContent = 'Appliquer cet ordre à l\'agenda';
  };
});

// Copie dans le presse-papier le message type avec le lien de réservation en ligne
document.getElementById('agenda-lien-rdv-btn').addEventListener('click', () => {
  const message = "Bonjour, vous pouvez réserver directement votre rendez-vous en ligne ici : https://www.technikhome.fr/rdv.html\nChoisissez le créneau qui vous convient et remplissez le formulaire, vous recevrez une confirmation par email. Jonathan – Technik-Home";
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = message; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try{ ok = document.execCommand('copy'); }catch(e){}
    document.body.removeChild(ta);
    showToast(ok ? 'Message avec le lien copié' : 'Copie impossible', !ok);
  };
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(message).then(() => showToast('Message avec le lien copié')).catch(fallback);
  } else { fallback(); }
});

document.getElementById('depot-modalites-btn').addEventListener('click', () => {
  const message = "Bonjour, voici les modalités de dépôt :\n"
    + "Adresse : 165 rue Emile Zola, 62300 Lens\n"
    + "Dépôt et retrait : du lundi au vendredi, entre 16h et 18h\n"
    + "Merci de me prévenir avant de venir, pour un dépôt comme pour un retrait : 07 59 70 54 97\n"
    + "Le diagnostic est payant : 35 €\n"
    + "Jonathan – Technik-Home";
  const fallback = () => {
    const ta = document.createElement('textarea');
    ta.value = message; ta.style.position = 'fixed'; ta.style.opacity = '0';
    document.body.appendChild(ta); ta.select();
    let ok = false;
    try{ ok = document.execCommand('copy'); }catch(err){}
    document.body.removeChild(ta);
    showToast(ok ? 'Modalités de dépôt copiées' : 'Copie impossible', !ok);
  };
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(message).then(() => showToast('Modalités de dépôt copiées')).catch(fallback);
  } else { fallback(); }
});

document.getElementById('agenda-new-btn').addEventListener('click', () => {
  editingRdvAppId = null;
  editingRdvOriginal = null;
  populateNewRdvAppareilOptions();
  ['date','prenom','nom','adresse','cp','ville','tel','email','appareil','marque','modele','panne','note'].forEach(id => {
    const el = document.getElementById('newrdv-' + id);
    if(el) el.value = '';
  });
  const d = getDisplayDate(agendaDayOffset);
  const dYear = d.getFullYear();
  const dMonth = String(d.getMonth() + 1).padStart(2, '0');
  const dDay = String(d.getDate()).padStart(2, '0');
  document.getElementById('newrdv-date').value = `${dYear}-${dMonth}-${dDay}`;
  document.getElementById('newrdv-creneau').value = 'matin';
  document.getElementById('newrdv-type').value = '';
  window._newRdvDistanceKm = null;
  const distInfo = document.getElementById('newrdv-distance-info');
  if(distInfo) distInfo.style.display = 'none';
  document.querySelector('#view-agenda-new h2').textContent = 'Nouveau rendez-vous';
  document.getElementById('newrdv-save-btn').textContent = 'Enregistrer le rendez-vous';
  newrdvAppareilsSup = [];
  document.getElementById('newrdv-longue').checked = false;
  renderNewrdvAppareilsSupRows();

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-agenda-new').classList.add('active');
});

document.getElementById('agenda-detail-edit-btn').addEventListener('click', () => {
  if(!currentAgendaRdv) return;
  const r = currentAgendaRdv;
  editingRdvAppId = r.app_id;
  editingRdvOriginal = { date: r.date || '', creneau: r.creneau || 'matin' };
  populateNewRdvAppareilOptions();

  document.getElementById('newrdv-date').value = r.date || '';
  document.getElementById('newrdv-creneau').value = r.creneau || 'matin';
  document.getElementById('newrdv-type').value = r.type_rdv || '';
  document.getElementById('newrdv-prenom').value = r.prenom || '';
  document.getElementById('newrdv-nom').value = r.nom || '';
  document.getElementById('newrdv-adresse').value = r.adresse || '';
  document.getElementById('newrdv-adresse2').value = r.adresse2 || '';
  document.getElementById('newrdv-cp').value = r.cp || '';
  document.getElementById('newrdv-ville').value = r.ville || '';
  document.getElementById('newrdv-tel').value = r.tel || '';
  document.getElementById('newrdv-tel-interlocuteur').value = r.tel_interlocuteur || '';
  document.getElementById('newrdv-type-client').value = r.type_client || 'particulier';
  document.getElementById('newrdv-entreprise-nom').value = r.entreprise_nom || '';
  document.getElementById('newrdv-entreprise-siret').value = r.entreprise_siret || '';
  document.getElementById('newrdv-entreprise-fields').style.display = r.type_client === 'professionnel' ? 'block' : 'none';
  document.getElementById('newrdv-email').value = r.email || '';
  setAppareilValue(document.getElementById('newrdv-appareil'), document.getElementById('newrdv-appareil-autre'), r.appareil);
  document.getElementById('newrdv-marque').value = r.marque || '';
  document.getElementById('newrdv-modele').value = r.modele || '';
  document.getElementById('newrdv-panne').value = r.panne || '';
  document.getElementById('newrdv-note').value = r.note_technicien || '';
  try{
    newrdvAppareilsSup = r.appareils_supplementaires ? JSON.parse(r.appareils_supplementaires).map(a => newAppareilSupRow(a)) : [];
  }catch(e){ newrdvAppareilsSup = []; }
  document.getElementById('newrdv-longue').checked = !!r.intervention_longue;
  renderNewrdvAppareilsSupRows();

  document.querySelector('#view-agenda-new h2').textContent = 'Modifier le rendez-vous';
  document.getElementById('newrdv-save-btn').textContent = 'Enregistrer les modifications';
  window._newRdvDistanceKm = null;
  document.getElementById('newrdv-distance-info').style.display = 'none';
  geocoderEtCalculerDistanceRDV(r.adresse, r.cp, r.ville, r.lat_rdv, r.lon_rdv);

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-agenda-new').classList.add('active');
});

document.getElementById('agenda-new-back').addEventListener('click', () => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-agenda').classList.add('active');
  document.querySelector('.tab-btn[data-view="agenda"]').classList.add('active');
});

document.getElementById('newrdv-save-btn').addEventListener('click', async () => {
  const nom = document.getElementById('newrdv-nom').value.trim();
  const prenom = document.getElementById('newrdv-prenom').value.trim();
  const date = document.getElementById('newrdv-date').value;
  const creneau = document.getElementById('newrdv-creneau').value;
  if(!date){ showToast('Merci de choisir une date', true); return; }
  if(!nom && !prenom){ showToast('Merci de renseigner au moins le nom du client', true); return; }

  const dow = new Date(date + 'T00:00:00').getDay();
  if(dow === 0){
    // Dimanche : autorisé en saisie manuelle (tests / dépannage exceptionnel), avec confirmation
    if(!confirm('Ce rendez-vous tombe un dimanche (jour normalement non travaillé). Le créer quand même ?\n(Si l\'enregistrement échoue, exécute test-dimanche-ACTIVER.sql dans Supabase.)')) return;
  }

  // Vérifier si le jour est bloqué (vacances / formation)
  if(isDateBlocked(date)){
    const ok = confirm(`Cette date est marquée comme indisponible (vacances ou formation). Continuer quand même ?`);
    if(!ok) return;
  }

  // Avertissement (non bloquant) si le quota du créneau est déjà atteint (uniquement à la création)
  if(!editingRdvAppId){
    const cfg = await getAgendaParams();
    const isSam = dow === 6;
    const limit = {
      matin:     isSam ? cfg.quotaMatinSam : cfg.quotaMatin,
      apresmidi: isSam ? cfg.quotaAMSam    : cfg.quotaAM
    };
    try{
      const { data, error } = await sb.from(RDV_TABLE).select('creneau,appareils_supplementaires,intervention_longue').eq('date', date).neq('statut', 'annule');
      if(!error){
        const used = sommePoidsRdv((data || []).filter(r => r.creneau === creneau));
        const poidsNouveau = poidsRdv({
          appareils_supplementaires: newrdvAppareilsSup.filter(r => r.appareil || r.panne).length ? JSON.stringify(newrdvAppareilsSup.filter(r => r.appareil || r.panne)) : null,
          intervention_longue: document.getElementById('newrdv-longue').checked
        });
        if(used + poidsNouveau > limit[creneau]){
          const ok = confirm(`Ce créneau affiche déjà ${used} place(s) utilisée(s) sur ${limit[creneau]} et ce RDV en compte ${poidsNouveau}. Continuer quand même ?`);
          if(!ok) return;
        }
      }
    }catch(e){ console.error('Vérif quota agenda :', e); }
  }

  const btn = document.getElementById('newrdv-save-btn');
  btn.disabled = true;
  btn.textContent = editingRdvAppId ? 'Mise à jour…' : 'Enregistrement…';

  const row = {
    date: date,
    creneau: creneau,
    vu: true,
    nom: nom,
    prenom: prenom,
    adresse: document.getElementById('newrdv-adresse').value.trim(),
    adresse2: document.getElementById('newrdv-adresse2').value.trim(),
    cp: document.getElementById('newrdv-cp').value.trim(),
    ville: document.getElementById('newrdv-ville').value.trim(),
    tel: document.getElementById('newrdv-tel').value.trim(),
    tel_interlocuteur: document.getElementById('newrdv-tel-interlocuteur').value.trim() || null,
    type_client: document.getElementById('newrdv-type-client').value,
    entreprise_nom: document.getElementById('newrdv-type-client').value === 'professionnel' ? document.getElementById('newrdv-entreprise-nom').value.trim() : null,
    entreprise_siret: document.getElementById('newrdv-type-client').value === 'professionnel' ? document.getElementById('newrdv-entreprise-siret').value.trim() : null,
    email: document.getElementById('newrdv-email').value.trim(),
    appareil: (() => {
      const v = document.getElementById('newrdv-appareil').value;
      if(v === 'Autre'){
        const autre = document.getElementById('newrdv-appareil-autre').value.trim();
        if(autre) return autre;
      }
      return v;
    })(),
    marque: document.getElementById('newrdv-marque').value.trim() || null,
    modele: document.getElementById('newrdv-modele').value.trim() || null,
    panne: document.getElementById('newrdv-panne').value.trim(),
    appareils_supplementaires: (() => {
      const valides = newrdvAppareilsSup.filter(r => r.appareil || r.panne).map(r => {
        if(r.appareil === 'Autre' && r.appareilAutre && r.appareilAutre.trim()){
          return { ...r, appareil: r.appareilAutre.trim() };
        }
        return r;
      });
      return valides.length ? JSON.stringify(valides) : null;
    })(),
    intervention_longue: document.getElementById('newrdv-longue').checked,
    note_technicien: document.getElementById('newrdv-note').value.trim(),
    type_rdv: document.getElementById('newrdv-type').value.trim() || null,
    distance_km: window._newRdvDistanceKm || null
  };
  if(!editingRdvAppId){
    row.app_id = 'rdv_' + Date.now();
    row.statut = 'en_attente';
    if(window._rdvSavParentAppId){
      row.is_sav = true;
      row.sav_parent_app_id = window._rdvSavParentAppId;
      row.sav_raison = window._rdvSavRaison || '';
      row.type_rdv = 'sav';
      window._rdvSavParentAppId = null;
      window._rdvSavRaison = null;
    }
  }

  try{
    const { error } = editingRdvAppId
      ? await sb.from(RDV_TABLE).update(row).eq('app_id', editingRdvAppId)
      : await sb.from(RDV_TABLE).insert(row);
    if(error) throw error;

    // Créer ou lier le client automatiquement (uniquement à la création)
    if(!editingRdvAppId){
      const clientSearchInput = document.getElementById('newrdv-client-search');
      const preselectedId = clientSearchInput && clientSearchInput.dataset.selectedClientId;
      const clientId = preselectedId || await findOrCreateClient(row.nom, row.prenom, row.tel, row.email, row.adresse, row.cp, row.ville);
      if(clientId){
        await sb.from(RDV_TABLE).update({ client_id: clientId }).eq('app_id', row.app_id);
      }
      if(clientSearchInput){ clientSearchInput.value = ''; delete clientSearchInput.dataset.selectedClientId; }

      // Email de confirmation, uniquement si un email a été renseigné
      if(row.email){
        try{
          await sb.functions.invoke('send-rdv-confirmation', {
            body: {
              app_id: row.app_id,
              nom: row.nom,
              prenom: row.prenom,
              email: row.email,
              date: row.date,
              creneau: row.creneau,
              adresse: row.adresse,
              cp: row.cp,
              ville: row.ville,
              appareil: row.appareil,
              panne: row.panne
            }
          });
        }catch(emailErr){
          console.error('Erreur envoi email confirmation :', emailErr);
          showToast('RDV enregistré (email non envoyé)');
        }
      }
    } else if(editingRdvOriginal && row.email){
      // Modification d'un RDV existant : email dédié si la date ou le créneau a changé
      const dateChanged = row.date !== editingRdvOriginal.date || row.creneau !== editingRdvOriginal.creneau;
      if(dateChanged){
        try{
          await sb.functions.invoke('send-rdv-modification', {
            body: {
              app_id: editingRdvAppId,
              nom: row.nom,
              prenom: row.prenom,
              email: row.email,
              ancienne_date: editingRdvOriginal.date,
              ancien_creneau: editingRdvOriginal.creneau,
              date: row.date,
              creneau: row.creneau,
              adresse: row.adresse,
              cp: row.cp,
              ville: row.ville,
              appareil: row.appareil,
              panne: row.panne
            }
          });
        }catch(emailErr){
          console.error('Erreur envoi email modification :', emailErr);
          showToast('RDV modifié (email non envoyé)');
        }
      }
    }

    showToast(editingRdvAppId ? 'Rendez-vous modifié' : 'Rendez-vous enregistré');
    editingRdvAppId = null;
    editingRdvOriginal = null;
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    document.getElementById('view-agenda').classList.add('active');
    document.querySelector('.tab-btn[data-view="agenda"]').classList.add('active');
    renderAgenda();
  }catch(e){
    console.error('Erreur création RDV :', e);
    showToast('Échec de l\'enregistrement du rendez-vous', true);
  }
  btn.disabled = false;
  btn.textContent = editingRdvAppId ? 'Enregistrer les modifications' : 'Enregistrer le rendez-vous';
});

let currentId = null;

// ---------- Date du jour ----------
function todayISO(){
  // Construit la date au format YYYY-MM-DD à partir des composants LOCAUX
  // (toISOString() convertit en UTC et peut décaler d'un jour selon le fuseau horaire)
  const d = new Date();
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

function dateToLocalISO(d){
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

// ---------- Auto-suggestion ville depuis le code postal (API officielle gouv.fr) ----------
let villeAutocompleteTimeout = null;

function setupVilleAutocomplete(cpId, villeId, suggestionsId){
  const cpInput = document.getElementById(cpId);
  const villeInput = document.getElementById(villeId);
  const suggBox = document.getElementById(suggestionsId);
  if(!cpInput || !villeInput || !suggBox) return;

  cpInput.addEventListener('input', () => {
    clearTimeout(villeAutocompleteTimeout);
    suggBox.style.display = 'none';
    suggBox.innerHTML = '';
    const cp = cpInput.value.trim();
    if(!/^\d{5}$/.test(cp)) return;

    villeAutocompleteTimeout = setTimeout(async () => {
      try{
        const res = await fetch(`https://geo.api.gouv.fr/communes?codePostal=${cp}&fields=nom&format=json`);
        if(!res.ok) return;
        const villes = await res.json();
        if(!villes.length) return;

        if(villes.length === 1){
          villeInput.value = villes[0].nom;
        } else {
          suggBox.innerHTML = villes.map(v =>
            `<button type="button" class="btn btn-outline" style="font-size:0.8rem;padding:0.35rem 0.7rem;" data-ville="${escapeHtml(v.nom)}">${escapeHtml(v.nom)}</button>`
          ).join('');
          suggBox.style.display = 'flex';
          suggBox.querySelectorAll('[data-ville]').forEach(btn => {
            btn.addEventListener('click', () => {
              villeInput.value = btn.dataset.ville;
              suggBox.style.display = 'none';
              suggBox.innerHTML = '';
            });
          });
        }
      }catch(e){
        console.error('Erreur autocomplétion ville :', e);
      }
    }, 400);
  });
}

setupVilleAutocomplete('f-cp', 'f-ville', 'f-ville-suggestions');
setupVilleAutocomplete('depot-edit-cp', 'depot-edit-ville', 'depot-edit-ville-suggestions');

// ---------- Auto-suggestion adresse complète (API officielle Géoplateforme/IGN) ----------
let adresseAutocompleteTimeout = null;

function setupAdresseAutocomplete(adresseId, cpId, villeId, suggestionsId){
  const adresseInput = document.getElementById(adresseId);
  const cpInput = document.getElementById(cpId);
  const villeInput = document.getElementById(villeId);
  const suggBox = document.getElementById(suggestionsId);
  if(!adresseInput || !cpInput || !villeInput || !suggBox) return;

  function hideSuggestions(){
    suggBox.style.display = 'none';
    suggBox.innerHTML = '';
  }

  adresseInput.addEventListener('input', () => {
    clearTimeout(adresseAutocompleteTimeout);
    const text = adresseInput.value.trim();
    if(text.length < 4){ hideSuggestions(); return; }

    adresseAutocompleteTimeout = setTimeout(async () => {
      try{
        const url = `https://data.geopf.fr/geocodage/completion/?text=${encodeURIComponent(text)}&type=StreetAddress&maximumResponses=5&terr=METROPOLE`;
        const res = await fetch(url);
        if(!res.ok){ hideSuggestions(); return; }
        const data = await res.json();
        const results = data.results || [];
        if(!results.length){ hideSuggestions(); return; }

        suggBox.innerHTML = results.map((r, idx) =>
          `<div class="addr-suggestion-item" data-idx="${idx}" style="padding:0.6rem 0.8rem;cursor:pointer;border-bottom:1px solid rgba(255,255,255,0.06);font-size:0.88rem;">${escapeHtml(r.fulltext || '')}</div>`
        ).join('');
        suggBox.style.display = 'block';

        suggBox.querySelectorAll('.addr-suggestion-item').forEach(item => {
          item.addEventListener('click', () => {
            const r = results[parseInt(item.dataset.idx)];
            // fulltext est du type "12 Rue Emile Zola, 62300 Lens" -> on garde la partie avant la virgule
            let streetPart = r.fulltext || r.name || '';
            const commaIdx = streetPart.indexOf(',');
            if(commaIdx !== -1) streetPart = streetPart.slice(0, commaIdx);
            adresseInput.value = streetPart.trim();
            if(r.zipcode) cpInput.value = r.zipcode;
            if(r.city) villeInput.value = r.city;
            hideSuggestions();
          });
          item.addEventListener('mouseenter', () => { item.style.background = 'rgba(255,255,255,0.08)'; });
          item.addEventListener('mouseleave', () => { item.style.background = 'transparent'; });
        });
      }catch(e){
        console.error('Erreur autocomplétion adresse :', e);
        hideSuggestions();
      }
    }, 350);
  });

  // Ferme les suggestions si on clique ailleurs
  document.addEventListener('click', (e) => {
    if(e.target !== adresseInput && !suggBox.contains(e.target)){
      hideSuggestions();
    }
  });
}

setupAdresseAutocomplete('f-adresse', 'f-cp', 'f-ville', 'f-adresse-suggestions');
setupAdresseAutocomplete('depot-edit-adresse', 'depot-edit-cp', 'depot-edit-ville', 'depot-edit-adresse-suggestions');
setupAdresseAutocomplete('cf-adresse', 'cf-cp', 'cf-ville', 'cf-adresse-suggestions');
setupAdresseAutocomplete('newrdv-adresse', 'newrdv-cp', 'newrdv-ville', 'newrdv-adresse-suggestions');

// --- Distance depuis Lens pour le nouveau RDV ---
const LENS_COORDS = { lon: 2.8275, lat: 50.4322 };

// Calcule la distance depuis Lens à partir d'une adresse déjà connue (préremplissage),
// en géocodant l'adresse texte si on n'a pas déjà des coordonnées précises.
async function geocoderEtCalculerDistanceRDV(adresse, cp, ville, latConnu, lonConnu){
  if(latConnu != null && lonConnu != null){
    return fetchDistanceRDV(latConnu, lonConnu);
  }
  if(!adresse && !cp && !ville) return;
  try{
    const q = [separerComplementAdresse(adresse).rue, cp, ville].filter(Boolean).join(' ');
    const res = await fetch(`https://data.geopf.fr/geocodage/completion/?text=${encodeURIComponent(q)}&maximumResponses=1&terr=METROPOLE`);
    const data = await res.json();
    const point = data.results && data.results[0];
    const lat = point ? parseFloat(point.y) : null;
    const lon = point ? parseFloat(point.x) : null;
    // Filet de sécurité : rejeter tout résultat hors de la France métropolitaine
    // (évite qu'une adresse ambiguë ne pointe vers un endroit totalement différent)
    const dansMetropole = lat != null && lon != null && lat >= 41 && lat <= 51.5 && lon >= -5.5 && lon <= 9.7;
    if(dansMetropole){
      await fetchDistanceRDV(lat, lon);
    }
  }catch(e){}
}

async function fetchDistanceRDV(lat, lon){
  const infoEl = document.getElementById('newrdv-distance-info');
  const kmEl   = document.getElementById('newrdv-distance-km');
  try{
    const url = `https://data.geopf.fr/navigation/itineraire?resource=bdtopo-osrm&profile=car&optimization=shortest&start=${LENS_COORDS.lon},${LENS_COORDS.lat}&end=${lon},${lat}&geometryFormat=geojson`;
    const res = await fetch(url);
    const data = await res.json();
    const distM = data.distance || (data.routes && data.routes[0] && data.routes[0].distance);
    if(distM){
      const distKm = parseFloat((distM / 1000).toFixed(1));
      if(kmEl){ kmEl.textContent = distKm + ' km'; }
      if(infoEl){ infoEl.style.display = 'block'; }
      window._newRdvDistanceKm = distKm;
      return distKm;
    }
  }catch(e){}
  // Fallback vol d'oiseau
  const R = 6371, dLat = (lat - LENS_COORDS.lat) * Math.PI/180, dLon = (lon - LENS_COORDS.lon) * Math.PI/180;
  const a = Math.sin(dLat/2)**2 + Math.cos(LENS_COORDS.lat*Math.PI/180)*Math.cos(lat*Math.PI/180)*Math.sin(dLon/2)**2;
  const distKm = parseFloat((R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1-a))).toFixed(1));
  if(kmEl){ kmEl.textContent = `~${distKm} km (vol d'oiseau)`; }
  if(infoEl){ infoEl.style.display = 'block'; }
  window._newRdvDistanceKm = distKm;
  return distKm;
}

// Écouter les suggestions de l'autocomplete newrdv pour déclencher la distance
(function patchNewRdvDistance(){
  const input = document.getElementById('newrdv-adresse');
  const box   = document.getElementById('newrdv-adresse-suggestions');
  if(!input || !box) return;
  // Observer les clics sur les suggestions (après que setupAdresseAutocomplete les a créées)
  box.addEventListener('click', async () => {
    // Attendre que les champs soient remplis
    setTimeout(async () => {
      const cp = document.getElementById('newrdv-cp').value;
      const ville = document.getElementById('newrdv-ville').value;
      if(cp && ville){
        try{
          const res = await fetch(`https://data.geopf.fr/geocodage/completion/?text=${encodeURIComponent(cp + ' ' + ville)}&maximumResponses=1&terr=METROPOLE`);
          const data = await res.json();
          const r = data.results && data.results[0];
          const latR = r ? parseFloat(r.y) : null;
          const lonR = r ? parseFloat(r.x) : null;
          if(latR != null && lonR != null && latR >= 41 && latR <= 51.5 && lonR >= -5.5 && lonR <= 9.7) fetchDistanceRDV(latR, lonR);
        }catch(e){}
      }
    }, 100);
  });
  // Aussi sur changement de CP manuel
  document.getElementById('newrdv-cp').addEventListener('change', async () => {
    const cp = document.getElementById('newrdv-cp').value;
    const ville = document.getElementById('newrdv-ville').value;
    if(cp.length === 5 && ville){
      try{
        const res = await fetch(`https://data.geopf.fr/geocodage/completion/?text=${encodeURIComponent(cp + ' ' + ville)}&maximumResponses=1&terr=METROPOLE`);
        const data = await res.json();
        const r = data.results && data.results[0];
        const latR = r ? parseFloat(r.y) : null;
        const lonR = r ? parseFloat(r.x) : null;
        if(latR != null && lonR != null && latR >= 41 && latR <= 51.5 && lonR >= -5.5 && lonR <= 9.7) fetchDistanceRDV(latR, lonR);
      }catch(e){}
    } else {
      const infoEl = document.getElementById('newrdv-distance-info');
      if(infoEl) infoEl.style.display = 'none';
    }
  });
})();

document.getElementById('header-date').textContent = new Date().toLocaleDateString('fr-FR', {weekday:'long', year:'numeric', month:'long', day:'numeric'});
document.getElementById('f-date').value = todayISO();

// ---------- Navigation onglets ----------
document.querySelectorAll('.tab-btn[data-view]').forEach(btn => {
  btn.addEventListener('click', () => {
    document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
    document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
    btn.classList.add('active');
    document.getElementById('view-' + btn.dataset.view).classList.add('active');
    if(btn.dataset.view === 'list') renderList();
    if(btn.dataset.view === 'agenda') renderAgenda();
    if(btn.dataset.view === 'stats') renderStats();
    if(btn.dataset.view === 'stock') renderStock();
    if(btn.dataset.view === 'depot') renderDepots();
    if(btn.dataset.view === 'codes') cdInit(document.getElementById('codes-root'), {});
  });
});

document.getElementById('tab-new').addEventListener('click', () => {
  openNouveauDossier();
});

// ---------- Export CSV des interventions terminées non facturées ----------
function csvEscape(val){
  const str = String(val ?? '');
  if(str.includes(';') || str.includes('"') || str.includes('\n')){
    return '"' + str.replace(/"/g, '""') + '"';
  }
  return str;
}

document.getElementById('export-non-factures-btn').addEventListener('click', () => {
  const aFacturer = reports.filter(r =>
    !r._isDraft &&
    (r.statut === 'Terminée' || r.statut === 'Non_reparable') &&
    !r['facture-creee']
  );

  if(!aFacturer.length){
    showToast('Aucune intervention en attente de facturation');
    return;
  }

  const headers = ['Nom','Prénom','Adresse','Code postal','Ville','Téléphone','Email'];
  const rows = aFacturer.map(r => [
    r.nom || '',
    r.prenom || '',
    r.adresse || '',
    r.cp || '',
    r.ville || '',
    r.tel || '',
    r.email || ''
  ]);

  const csvContent = [headers, ...rows].map(row => row.map(csvEscape).join(';')).join('\r\n');
  const blob = new Blob(['\uFEFF' + csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `non-factures-${new Date().toISOString().slice(0,10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);

  showToast(`${aFacturer.length} intervention(s) exportée(s)`);
});

// ---------- Mode étapes ----------
const TOTAL_STEPS = 9;
let currentStep = 1;

// ---------- Brouillon (sauvegarde automatique) ----------
function saveDraft(){
  try{
    const data = collectFormData();
    data.id = currentId;
    data._draftStep = currentStep;
    if(!hasDraftContent(data)){
      clearDraft();
      return;
    }
    localStorage.setItem(DRAFT_KEY, JSON.stringify(data));
  }catch(e){}
}

function clearDraft(){
  localStorage.removeItem(DRAFT_KEY);
}

function hasDraftContent(data){
  // Considère qu'il y a un brouillon utile si au moins un champ texte/coché est rempli
  const skip = ['date','heure','technicien','statut','paiement-statut','reste-encaisser','livraison','cout-total','ref','id','_draftStep','photos','plaquePhoto','signature','remise-type','duree'];
  for(const key in data){
    if(skip.includes(key)) continue;
    const val = data[key];
    if(val === true) return true;
    if(typeof val === 'string' && val.trim() !== '') return true;
  }
  if(Array.isArray(data.photos) && data.photos.length) return true;
  if(data.signature) return true;
  if(data.plaquePhoto) return true;
  return false;
}

function goToStep(n, direction){
  if(n < 1) n = 1;
  if(n > TOTAL_STEPS) n = TOTAL_STEPS;

  // Étape 4 (Pièces détachées) sautée si l'intervention ne nécessite pas de pièce
  const besoinPiece = document.getElementById('f-besoin-piece').checked;
  if(n === 4 && !besoinPiece){
    n = (direction === 'back') ? 3 : 5;
  }

  currentStep = n;
  document.querySelectorAll('.step').forEach(el => {
    el.classList.toggle('active', parseInt(el.dataset.step, 10) === currentStep);
  });
  document.getElementById('step-progress-bar').style.width = (currentStep / TOTAL_STEPS * 100) + '%';
  document.getElementById('step-counter').textContent = `Étape ${currentStep} / ${TOTAL_STEPS}`;

  const prevBtn = document.getElementById('step-prev');
  const nextBtn = document.getElementById('step-next');
  prevBtn.disabled = (currentStep === 1);
  if(currentStep === TOTAL_STEPS){
    nextBtn.style.display = '';
    nextBtn.textContent = 'Enregistrer';
  } else {
    nextBtn.style.display = '';
    nextBtn.textContent = 'Suivant';
  }
  // Remonter en haut de l'écran à chaque changement d'étape
  window.scrollTo({top:0, behavior:'smooth'});
  saveDraft();
}

document.getElementById('step-prev').addEventListener('click', () => goToStep(currentStep - 1, 'back'));
document.getElementById('step-next').addEventListener('click', () => {
  if(currentStep === TOTAL_STEPS){
    document.getElementById('save-btn').click();
  } else {
    goToStep(currentStep + 1, 'forward');
  }
});
function goToList(){
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelector('.tab-btn[data-view="list"]').classList.add('active');
  document.getElementById('view-list').classList.add('active');
  renderList();
  window.scrollTo({top:0, behavior:'smooth'});
}
// step-home bouton supprimé
document.addEventListener('visibilitychange', () => {
  if(document.hidden && document.getElementById('view-form').classList.contains('active')){
    saveDraft();
  }
});

// ---------- Libellés partagés ----------
const STATUT_LABELS = {
  'Terminée':'Terminée — appareil fonctionnel',
  'Attente_piece':'En attente',
  'En_devis':'En devis',
  'Non_reparable':'Non réparable / irréparable'
};
const PAIEMENT_LABELS = {
  'Paye_total':'Payé en totalité',
  'Acompte':'Acompte versé',
  'Non_paye':'Non payé / facture à envoyer',
  'Gratuit':'Gratuit (devis / garantie)'
};

// ---------- Génération de référence ----------
function generateRef(){
  const year = new Date().getFullYear();
  const prefix = 'TH-' + year + '-';
  const existing = reports
    .filter(r => r.ref && r.ref.startsWith(prefix))
    .map(r => parseInt(r.ref.split('-').pop(), 10))
    .filter(n => !isNaN(n));
  const next = existing.length ? Math.max(...existing) + 1 : 1;
  return prefix + String(next).padStart(4, '0');
}

// ---------- Affichage / masquage champs conditionnels ----------
// ---------- Préremplissage automatique de la main d'œuvre selon le type d'appareil ----------
// Tarifs unifiés : un forfait à domicile, un forfait diagnostic en atelier.
// Tant que les anciens tarifs (60/65/70 ou 25/45) n'ont pas été enregistrés une fois, on affiche 70 € et 35 €.
function v2Tarifs(p){
  p = p || {};
  const dom = (p.tarifCuisson === p.tarifLavage && p.tarifLavage === p.tarifFroid && p.tarifFroid) ? p.tarifFroid : 70;
  const ate = (p.tarifManette === p.tarifConsole && p.tarifConsole) ? p.tarifConsole : 35;
  return { domicile: dom, atelier: ate };
}

async function autoFillMainOeuvre(appareil, seulementSiVide){
  if(!appareil) return;
  if(!_agendaConfigCache){ try{ await getAgendaParams(); }catch(e){ return; } }
  const t = v2Tarifs(_agendaConfigCache || {});
  const lieuEl = document.getElementById('f-lieu-inter');
  const prix = (lieuEl && lieuEl.value === 'atelier') ? t.atelier : t.domicile;
  const moField = document.getElementById('f-cout-mo');
  if(!moField) return;
  if(seulementSiVide && moField.value !== '' && String(moField.value) !== String(window._moAuto)) return;
  moField.value = prix;
  window._moAuto = prix;
  recalcTotal();
}

document.getElementById('f-lieu-inter')?.addEventListener('change', () => {
  const a = document.getElementById('f-appareil').value;
  if(a) autoFillMainOeuvre(a, true);
});

// Par défaut : à domicile ; en atelier quand le compte-rendu part d'un bon de dépôt
(function(){
  const rf = resetForm;
  resetForm = function(){ rf.apply(this, arguments); const l = document.getElementById('f-lieu-inter'); if(l) l.value = 'domicile'; window._moAuto = undefined; };
})();
document.getElementById('depot-detail-create-cr')?.addEventListener('click', () => {
  const l = document.getElementById('f-lieu-inter'); if(!l) return;
  setTimeout(() => {
    if(!document.getElementById('view-form').classList.contains('active')) return;
    l.value = 'atelier';
    const a = document.getElementById('f-appareil').value;
    if(a) autoFillMainOeuvre(a, true);
  }, 120);
});

document.getElementById('f-appareil').addEventListener('change', (e) => {
  autoFillMainOeuvre(e.target.value);
  const autreEl = document.getElementById('f-appareil-autre');
  if(e.target.value === 'Autre'){ autreEl.style.display = 'block'; autreEl.focus(); }
  else { autreEl.style.display = 'none'; autreEl.value = ''; }
});

document.getElementById('newrdv-appareil')?.addEventListener('change', (e) => {
  const autreEl = document.getElementById('newrdv-appareil-autre');
  if(e.target.value === 'Autre'){ autreEl.style.display = 'block'; autreEl.focus(); }
  else { autreEl.style.display = 'none'; autreEl.value = ''; }
});

document.getElementById('f-evenement-exterieur').addEventListener('change', e => {
  document.getElementById('evenement-type-field').style.display = e.target.checked ? 'block' : 'none';
  document.getElementById('evenement-details-field').style.display = e.target.checked ? 'block' : 'none';
});

document.getElementById('f-commande-piece').addEventListener('change', e => {
  document.getElementById('commande-piece-fields').style.display = e.target.checked ? 'block' : 'none';
  if(e.target.checked && !commandePieceRows.length){
    commandePieceRows = [newCommandePieceRow()];
    renderCommandePieceRows();
  }
});

// ---------- Bouton "Commander une pièce" : révèle directement le formulaire, sans étape intermédiaire ----------
document.getElementById('toggle-commande-piece-btn').addEventListener('click', () => {
  const checkbox = document.getElementById('f-commande-piece');
  checkbox.checked = !checkbox.checked;
  checkbox.dispatchEvent(new Event('change'));
  const btn = document.getElementById('toggle-commande-piece-btn');
  btn.classList.toggle('btn-secondary', checkbox.checked);
  btn.classList.toggle('btn-outline', !checkbox.checked);
});

// ---------- Effet de la garantie : client ne paie rien ----------
document.getElementById('f-garantie').addEventListener('change', e => {
  const paiementSelect = document.getElementById('f-paiement-statut');
  if(e.target.checked){
    paiementSelect.value = 'Gratuit';
    paiementSelect.disabled = true;
  } else {
    paiementSelect.disabled = false;
    paiementSelect.value = 'Paye_total';
  }
  paiementSelect.dispatchEvent(new Event('change'));
  recalcTotal();
});
document.getElementById('f-paiement-statut').addEventListener('change', e => {
  document.getElementById('acompte-field').style.display = (e.target.value === 'Acompte') ? 'block' : 'none';
  updateResteAEncaisser();
});
document.getElementById('f-paiement-moyen').addEventListener('change', e => {
  document.getElementById('paiement-mixte-fields').style.display = (e.target.value === 'Mixte') ? 'grid' : 'none';
});
document.getElementById('f-paiement-especes').addEventListener('input', () => {
  const total = parseFloat(document.getElementById('f-cout-total').value) || 0;
  const especes = parseFloat(document.getElementById('f-paiement-especes').value) || 0;
  const reste = Math.max(0, total - especes);
  document.getElementById('f-paiement-carte').value = reste.toFixed(2);
});

// ---------- Calcul automatique du total et du reste à encaisser ----------
function updateResteAEncaisser(){
  const total = parseFloat(document.getElementById('f-cout-total').value) || 0;
  const statut = document.getElementById('f-paiement-statut').value;
  let reste = 0;
  if(statut === 'Paye_total' || statut === 'Gratuit'){
    reste = 0;
  } else if(statut === 'Acompte'){
    const acompte = parseFloat(document.getElementById('f-acompte-montant').value) || 0;
    reste = total - acompte;
  } else if(statut === 'Non_paye'){
    reste = total;
  }
  if(reste < 0) reste = 0;
  document.getElementById('f-reste-encaisser').value = reste.toFixed(2);
}

function calculerTotalAvecRemise(){
  const mo = parseFloat(document.getElementById('f-cout-mo').value) || 0;
  const pieces = parseFloat(document.getElementById('f-cout-pieces').value) || 0;
  const depl = parseFloat(document.getElementById('f-cout-deplacement').value) || 0;
  const sousTotal = mo + pieces + depl + prestationRows.reduce((sum, p) => sum + (parseFloat(p.prix) || 0), 0);
  const remiseValeur = parseFloat(document.getElementById('f-remise-valeur').value) || 0;
  const remiseType = document.getElementById('f-remise-type').value;
  const remiseMontant = remiseValeur > 0 ? Math.min(sousTotal, remiseType === 'pct' ? sousTotal * (remiseValeur/100) : remiseValeur) : 0;
  return Math.max(0, sousTotal - remiseMontant);
}

['f-cout-mo','f-cout-pieces','f-cout-deplacement','f-remise-valeur','f-remise-type'].forEach(id => {
  document.getElementById(id).addEventListener('input', () => {
    document.getElementById('f-cout-total').value = calculerTotalAvecRemise().toFixed(2);
    updateResteAEncaisser();
  });
  document.getElementById(id).addEventListener('change', () => {
    document.getElementById('f-cout-total').value = calculerTotalAvecRemise().toFixed(2);
    updateResteAEncaisser();
  });
});

document.getElementById('f-acompte-montant').addEventListener('input', updateResteAEncaisser);
document.getElementById('f-cout-total').addEventListener('input', updateResteAEncaisser);

// ---------- Pré-remplissage du coût pièce dans la facturation ----------
function recalcTotal(){
  document.getElementById('f-cout-total').value = calculerTotalAvecRemise().toFixed(2);
  updateResteAEncaisser();
}

function renderPrestationRows(){
  const c = document.getElementById('prestations-rows');
  if(!c) return;
  const st = 'padding:0.5rem 0.5rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.85rem;box-sizing:border-box;';
  c.innerHTML = prestationRows.map((p, i) => `
    <div style="display:grid;grid-template-columns:1fr;gap:0.35rem;border:1px solid var(--border);border-radius:10px;padding:0.6rem;margin-bottom:0.5rem;">
      <input type="text" class="prest-libelle" data-i="${i}" placeholder="ex : Réparation carte électronique" value="${escapeHtml(p.libelle || '')}" style="${st}">
      <div style="display:grid;grid-template-columns:1fr 1fr auto;gap:0.4rem;">
        <input type="number" class="prest-prix" data-i="${i}" placeholder="Prix facturé (€)" step="0.01" min="0" value="${p.prix === '' || p.prix == null ? '' : p.prix}" style="${st}">
        <input type="number" class="prest-cout" data-i="${i}" placeholder="Coût composants (€)" step="0.01" min="0" value="${p.cout === '' || p.cout == null ? '' : p.cout}" style="${st}">
        <button type="button" class="btn btn-outline prest-del" data-i="${i}" style="padding:0.4rem 0.6rem;color:var(--red,#e05252);">✕</button>
      </div>
    </div>`).join('');
  c.querySelectorAll('.prest-libelle').forEach(el => el.addEventListener('input', () => { prestationRows[+el.dataset.i].libelle = el.value; }));
  c.querySelectorAll('.prest-prix').forEach(el => el.addEventListener('input', () => { prestationRows[+el.dataset.i].prix = el.value; recalcTotal(); }));
  c.querySelectorAll('.prest-cout').forEach(el => el.addEventListener('input', () => { prestationRows[+el.dataset.i].cout = el.value; }));
  c.querySelectorAll('.prest-del').forEach(el => el.addEventListener('click', () => { prestationRows.splice(+el.dataset.i, 1); renderPrestationRows(); recalcTotal(); }));
}
document.getElementById('prestation-add-btn').addEventListener('click', () => {
  prestationRows.push({ libelle: '', prix: '', cout: '' });
  renderPrestationRows();
});

// ---------- Barème de marge automatique sur prix fournisseur ----------
const BAREME_MARGE = [
  { min: 0,   max: 20,       taux: 3.00 },
  { min: 20,  max: 50,       taux: 0.70 },
  { min: 50,  max: 100,      taux: 0.50 },
  { min: 100, max: 200,      taux: 0.25 },
  { min: 200, max: Infinity, taux: 0.20 }
];

function calculerPrixVente(prixFournisseur, fraisLivraison){
  const palier = BAREME_MARGE.find(p => prixFournisseur >= p.min && prixFournisseur < p.max) || BAREME_MARGE[BAREME_MARGE.length - 1];
  const prixAvecMarge = prixFournisseur * (1 + palier.taux);
  // Arrondi à l'euro le plus proche pour le prix facturé au client (pas de centimes) :
  // < 0,50 → arrondi en dessous, ≥ 0,50 → arrondi au-dessus
  return Math.round(prixAvecMarge + (fraisLivraison || 0));
}

// ---------- Calculatrice rapide (indépendante des comptes-rendus) ----------
let calcRows = [];

function newCalcRow(){
  return { id: 'cc' + Date.now() + Math.random().toString(36).slice(2,7), prixHt: '', tva: 20, prixConseille: '', baseMarge: 'ttc' };
}

function coutReelCalcRow(row){
  const ht = parseNumFr(row.prixHt) || 0;
  const tva = parseNumFr(row.tva);
  return ht * (1 + (isNaN(tva) ? 20 : tva) / 100);
}

function baseMargeCalcRow(row){
  return row.baseMarge === 'conseille' ? (parseNumFr(row.prixConseille) || 0) : coutReelCalcRow(row);
}

function renderCalcRows(){
  const container = document.getElementById('calc-piece-rows');
  if(!container) return;
  container.innerHTML = calcRows.map(row => `
    <div class="cc-row" data-row-id="${row.id}" style="margin-bottom:0.9rem;padding-bottom:0.6rem;border-bottom:1px solid var(--border);">
      <label style="font-size:0.75rem;color:var(--text-muted);display:block;margin-bottom:0.25rem;">Prix réellement payé</label>
      <div style="display:flex;gap:0.4rem;margin-bottom:0.3rem;">
        <input type="text" inputmode="decimal" class="cc-row-prix-ht" placeholder="Prix HT (€)" value="${row.prixHt}"
          style="flex:1;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);box-sizing:border-box;">
        <input type="text" inputmode="decimal" class="cc-row-tva" placeholder="TVA %" value="${row.tva}"
          style="width:80px;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);box-sizing:border-box;">
        ${calcRows.length > 1 ? `<button type="button" class="cc-row-remove btn btn-outline" style="padding:0.5rem 0.7rem;color:var(--red,#e05252);">✕</button>` : ''}
      </div>
      <div class="cc-row-cout-reel-preview" style="font-size:0.75rem;color:var(--text-muted);margin-bottom:0.6rem;">→ Coût réel (TTC) : <strong>${coutReelCalcRow(row).toFixed(2)} €</strong></div>

      <label style="font-size:0.75rem;color:var(--text-muted);display:block;margin-bottom:0.25rem;">Prix conseillé <span style="opacity:0.7;">(facultatif)</span></label>
      <input type="text" inputmode="decimal" class="cc-row-conseille" placeholder="Prix conseillé (€)" value="${row.prixConseille}"
        style="width:100%;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);box-sizing:border-box;margin-bottom:0.5rem;">

      <label style="font-size:0.75rem;color:var(--text-muted);display:block;margin-bottom:0.25rem;">Ma marge s'applique sur :</label>
      <div style="display:flex;gap:0.4rem;">
        <button type="button" class="cc-row-base-btn" data-base="ttc" style="flex:1;padding:0.4rem;border-radius:8px;border:1px solid ${row.baseMarge==='ttc'?'var(--orange)':'var(--border)'};background:${row.baseMarge==='ttc'?'rgba(245,166,35,0.12)':'transparent'};color:${row.baseMarge==='ttc'?'var(--orange)':'var(--text-muted)'};font-size:0.75rem;cursor:pointer;">Coût réel (TTC)</button>
        <button type="button" class="cc-row-base-btn" data-base="conseille" style="flex:1;padding:0.4rem;border-radius:8px;border:1px solid ${row.baseMarge==='conseille'?'var(--orange)':'var(--border)'};background:${row.baseMarge==='conseille'?'rgba(245,166,35,0.12)':'transparent'};color:${row.baseMarge==='conseille'?'var(--orange)':'var(--text-muted)'};font-size:0.75rem;cursor:pointer;">Prix conseillé</button>
      </div>
    </div>`).join('');

  container.querySelectorAll('.cc-row').forEach(rowEl => {
    const id = rowEl.dataset.rowId;
    const row = calcRows.find(r => r.id === id);
    rowEl.querySelector('.cc-row-prix-ht').addEventListener('input', e => {
      row.prixHt = e.target.value;
      rowEl.querySelector('.cc-row-cout-reel-preview').innerHTML = `→ Coût réel (TTC) : <strong>${coutReelCalcRow(row).toFixed(2)} €</strong>`;
      recalcQuickCalc();
    });
    rowEl.querySelector('.cc-row-tva').addEventListener('input', e => {
      row.tva = e.target.value;
      rowEl.querySelector('.cc-row-cout-reel-preview').innerHTML = `→ Coût réel (TTC) : <strong>${coutReelCalcRow(row).toFixed(2)} €</strong>`;
      recalcQuickCalc();
    });
    rowEl.querySelector('.cc-row-conseille').addEventListener('input', e => { row.prixConseille = e.target.value; recalcQuickCalc(); });
    rowEl.querySelectorAll('.cc-row-base-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        row.baseMarge = btn.dataset.base;
        renderCalcRows();
        recalcQuickCalc();
      });
    });
    rowEl.querySelector('.cc-row-remove')?.addEventListener('click', () => {
      calcRows = calcRows.filter(r => r.id !== id);
      renderCalcRows();
      recalcQuickCalc();
    });
  });
}

function populerSelectLivraisonCalc(){
  const sel = document.getElementById('calc-livraison');
  if(!sel) return;
  const valeurActuelle = sel.value;
  const tarifs = (_agendaConfigCache && _agendaConfigCache.tarifsLivraison && _agendaConfigCache.tarifsLivraison.length)
    ? _agendaConfigCache.tarifsLivraison
    : defaultTarifsLivraison();
  sel.innerHTML = tarifs.map((t, i) => `<option value="${i}">${escapeHtml(t.label||'Sans nom')} (${(t.prix||0).toFixed(2)}€)</option>`).join('');
  if([...sel.options].some(o => o.value === valeurActuelle)) sel.value = valeurActuelle;
}

function recalcQuickCalc(){
  populerSelectLivraisonCalc();
  const tarifs = (_agendaConfigCache && _agendaConfigCache.tarifsLivraison && _agendaConfigCache.tarifsLivraison.length)
    ? _agendaConfigCache.tarifsLivraison
    : defaultTarifsLivraison();
  const idxLivraison = parseInt(document.getElementById('calc-livraison').value, 10);
  const livraison = tarifs[idxLivraison] ? (parseFloat(tarifs[idxLivraison].prix) || 0) : (tarifs[0] ? tarifs[0].prix : 10);
  const validRows = calcRows.filter(r => coutReelCalcRow(r) > 0 || parseFloat(r.prixConseille) > 0);
  const totalPieces = validRows.reduce((s,r) => {
    const base = baseMargeCalcRow(r);
    return s + (base > 0 ? calculerPrixVente(base, 0) : 0);
  }, 0) + (validRows.length ? livraison : 0);
  const mo = parseFloat(document.getElementById('calc-mo').value) || 0;
  const depl = parseFloat(document.getElementById('calc-deplacement').value) || 0;
  const total = totalPieces + mo + depl;

  const fmt = n => n.toLocaleString('fr-FR', { minimumFractionDigits:2, maximumFractionDigits:2 }) + ' €';
  document.getElementById('calc-out-pieces').textContent = fmt(totalPieces);
  document.getElementById('calc-out-mo').textContent = fmt(mo);
  document.getElementById('calc-out-depl').textContent = fmt(depl);
  document.getElementById('calc-out-total').textContent = fmt(total);
}

document.getElementById('calc-piece-add-btn').addEventListener('click', () => {
  calcRows.push(newCalcRow());
  renderCalcRows();
});
document.getElementById('calc-livraison').addEventListener('change', recalcQuickCalc);
document.getElementById('calc-mo').addEventListener('input', recalcQuickCalc);
document.getElementById('calc-deplacement').addEventListener('input', recalcQuickCalc);

// ---------- Bouton calculatrice déplaçable (glisser-déposer) ----------
(function initDraggableCalcFab(){
  const fab = document.getElementById('calc-fab-btn');
  const SIZE = 56, MARGIN = 8;
  let startX, startY, startLeft, startTop, dragging = false, moved = false;

  function clamp(val, min, max){ return Math.min(Math.max(val, min), max); }

  function applyPosition(left, top){
    left = clamp(left, MARGIN, window.innerWidth - SIZE - MARGIN);
    top = clamp(top, MARGIN, window.innerHeight - SIZE - MARGIN);
    fab.style.left = left + 'px';
    fab.style.top = top + 'px';
  }

  // Restaurer la position mémorisée, sinon position par défaut (bas-droite, au-dessus du pouce)
  try{
    const saved = JSON.parse(localStorage.getItem('calcFabPos') || 'null');
    if(saved && typeof saved.left === 'number' && typeof saved.top === 'number'){
      applyPosition(saved.left, saved.top);
    } else {
      applyPosition(window.innerWidth - SIZE - 20, window.innerHeight - SIZE - 140);
    }
  }catch(e){
    applyPosition(window.innerWidth - SIZE - 20, window.innerHeight - SIZE - 140);
  }

  function getPoint(e){
    return e.touches && e.touches.length ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : { x: e.clientX, y: e.clientY };
  }

  function onStart(e){
    dragging = true; moved = false;
    const p = getPoint(e);
    startX = p.x; startY = p.y;
    const rect = fab.getBoundingClientRect();
    startLeft = rect.left; startTop = rect.top;
    fab.style.cursor = 'grabbing';
  }

  function onMove(e){
    if(!dragging) return;
    const p = getPoint(e);
    const dx = p.x - startX, dy = p.y - startY;
    if(Math.abs(dx) > 6 || Math.abs(dy) > 6) moved = true;
    if(moved){
      e.preventDefault();
      applyPosition(startLeft + dx, startTop + dy);
    }
  }

  function onEnd(){
    if(!dragging) return;
    dragging = false;
    fab.style.cursor = 'grab';
    if(moved){
      const rect = fab.getBoundingClientRect();
      localStorage.setItem('calcFabPos', JSON.stringify({ left: rect.left, top: rect.top }));
    } else {
      openCalcModal();
    }
  }

  fab.addEventListener('mousedown', onStart);
  window.addEventListener('mousemove', onMove);
  window.addEventListener('mouseup', onEnd);
  fab.addEventListener('touchstart', onStart, { passive: true });
  window.addEventListener('touchmove', onMove, { passive: false });
  window.addEventListener('touchend', onEnd);

  window.addEventListener('resize', () => {
    const rect = fab.getBoundingClientRect();
    applyPosition(rect.left, rect.top);
  });
})();

function openCalcModal(){
  if(!calcRows.length){ calcRows = [newCalcRow()]; }
  renderCalcRows();
  recalcQuickCalc();
  document.getElementById('calc-modal').style.display = 'flex';
}

document.getElementById('calc-modal-close').addEventListener('click', () => {
  document.getElementById('calc-modal').style.display = 'none';
});

// ---------- Commande de pièce(s) — lignes multiples ----------
let commandePieceRows = [];

// --- Tarifs de livraison réglables ---
let tarifsLivraisonRows = [];

function defaultTarifsLivraison(){
  return [{ label: 'Standard', prix: 10 }, { label: '24h', prix: 12 }];
}

function renderTarifsLivraisonRows(){
  const container = document.getElementById('p-livraison-rows');
  if(!container) return;
  container.innerHTML = tarifsLivraisonRows.map((t, i) => `
    <div style="display:flex;gap:0.5rem;align-items:center;margin-bottom:0.5rem;">
      <input type="text" class="tarif-livraison-label" data-i="${i}" placeholder="Ex : Express" value="${escapeHtml(t.label||'')}" style="flex:1;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);">
      <input type="number" class="tarif-livraison-prix" data-i="${i}" step="0.01" min="0" placeholder="Prix €" value="${t.prix ?? ''}" style="width:90px;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);">
      <button type="button" class="tarif-livraison-del" data-i="${i}" style="background:none;border:none;color:#e0584f;cursor:pointer;font-size:1.1rem;">✕</button>
    </div>
  `).join('');
  container.querySelectorAll('.tarif-livraison-label').forEach(el => el.addEventListener('input', e => {
    tarifsLivraisonRows[+e.target.dataset.i].label = e.target.value;
  }));
  container.querySelectorAll('.tarif-livraison-prix').forEach(el => el.addEventListener('input', e => {
    tarifsLivraisonRows[+e.target.dataset.i].prix = parseFloat(e.target.value) || 0;
  }));
  container.querySelectorAll('.tarif-livraison-del').forEach(el => el.addEventListener('click', e => {
    tarifsLivraisonRows.splice(+e.target.dataset.i, 1);
    renderTarifsLivraisonRows();
  }));
}

document.getElementById('p-livraison-add-btn')?.addEventListener('click', () => {
  tarifsLivraisonRows.push({ label: '', prix: 0 });
  renderTarifsLivraisonRows();
});

// Remplit le menu déroulant "Livraison" du formulaire de commande de pièce avec les tarifs réglés
function populerSelectLivraison(){
  const sel = document.getElementById('f-livraison');
  if(!sel) return;
  const valeurActuelle = sel.value;
  const tarifs = (_agendaConfigCache && _agendaConfigCache.tarifsLivraison && _agendaConfigCache.tarifsLivraison.length)
    ? _agendaConfigCache.tarifsLivraison
    : defaultTarifsLivraison();
  sel.innerHTML = tarifs.map((t, i) => `<option value="${i}">${escapeHtml(t.label||'Sans nom')} (${(t.prix||0).toFixed(2)}€)</option>`).join('');
  if([...sel.options].some(o => o.value === valeurActuelle)) sel.value = valeurActuelle;
}

// Découpe une désignation "A (Réf. 1), B (Réf. 2), C (Réf. 3)" (pièces fusionnées en une seule ligne
// lors d'une ancienne réouverture) en lignes séparées. Ne coupe que s'il y a au moins 2 "(Réf. …)".
function eclaterNomPiecesFusionne(texte){
  const t = (texte || '').toString();
  if((t.match(/\(\s*R[ée]f\.?/gi) || []).length < 2) return null;
  const parts = [];
  const re = /\s*([^,(][^(]*?)\s*\(\s*R[ée]f\.?\s*([^)]*)\)\s*(\[refus[ée]e par le client\])?\s*(?:,|$)/gi;
  let m, dernier = 0;
  while((m = re.exec(t)) !== null){
    parts.push({ nom: m[1].trim(), ref: (m[2] || '').trim(), refusee: !!m[3] });
    dernier = re.lastIndex;
  }
  const reste = t.slice(dernier).replace(/^[\s,]+/, '').trim();
  if(reste) parts.push({ nom: reste, ref: '', refusee: /refus[ée]e par le client/i.test(reste) });
  return parts.length >= 2 ? parts : null;
}

// Applique le découpage aux lignes restaurées : la 1re ligne garde les prix, les autres sont à compléter.
function eclaterLignesFusionnees(rows){
  const out = [];
  rows.forEach(r => {
    const parts = eclaterNomPiecesFusionne(r.nom);
    if(!parts){ out.push(r); return; }
    parts.forEach((p, i) => {
      if(i === 0) out.push(Object.assign({}, r, { nom: p.nom, ref: p.ref || r.ref || '' }));
      else out.push(newCommandePieceRow({ nom: p.nom, ref: p.ref, statutClient: p.refusee ? 'refusee' : (r.statutClient || 'acceptee'), motifRefus: p.refusee ? (r.motifRefus || '') : '' }));
    });
  });
  return out;
}

// Pièces commandées d'un CR prêtes à afficher une par ligne : découpe les désignations fusionnées
// ("A (Réf. 1), B (Réf. 2)…") et gère les anciens CR qui n'ont que le texte récapitulatif.
function piecesCommandeesPourAffichage(r){
  let base = Array.isArray(r.piecesCommandees) ? r.piecesCommandees.slice() : [];
  if(!base.length && r['piece-desc']){
    const parts = eclaterNomPiecesFusionne(r['piece-desc']);
    if(parts) base = [{ nom: r['piece-desc'], ref: '' }];
  }
  const out = [];
  base.forEach(p => {
    const parts = eclaterNomPiecesFusionne(p.nom);
    if(!parts){ out.push(p); return; }
    parts.forEach((q, i) => out.push(Object.assign({}, p, {
      nom: q.nom, ref: q.ref || (i === 0 ? p.ref : ''),
      prixVente: i === 0 ? p.prixVente : undefined,
      statutClient: q.refusee ? 'refusee' : p.statutClient
    })));
  });
  return out;
}

// Reconstruit une ligne par pièce commandée quand on rouvre un dossier (au lieu de tout fusionner en une ligne).
// Dossiers récents : le détail (prix HT, TVA, conseillé, base de marge) est dans le JSON → restitution exacte.
// Anciens dossiers : seul le prix de vente par pièce est connu → on retrouve un prix conseillé qui redonne
// ce même prix facturé, et on reporte le coût fournisseur total sur la 1re pièce pour ne rien fausser.
function restaurerLignesPiecesCommandees(report){
  const pieces = report.piecesCommandees;
  const aDetail = pieces.some(p => p.prixHt !== undefined || p.prixConseille !== undefined || p.baseMarge !== undefined);
  if(aDetail){
    return pieces.map(p => newCommandePieceRow({
      nom: p.nom || '', ref: p.ref || '',
      prixHt: p.prixHt ?? '', tva: (p.tva ?? 20),
      prixConseille: p.prixConseille ?? '',
      baseMarge: p.baseMarge || 'ttc',
      statutClient: p.statutClient || 'acceptee',
      motifRefus: p.motifRefus || ''
    }));
  }
  const coutTotal = parseNumFr(report['prix-fournisseur']) || 0;
  let coutPlace = false;
  return pieces.map(p => {
    const refusee = p.statutClient === 'refusee';
    const pv = parseFloat(p.prixVente) || 0;
    let conseille = '';
    if(!refusee && pv > 0){
      for(const palier of BAREME_MARGE){
        const v = pv / (1 + palier.taux);
        if(v >= palier.min && v < palier.max && calculerPrixVente(v, 0) === Math.round(pv)){ conseille = String(Math.round(v * 100) / 100); break; }
      }
      if(conseille === '') conseille = String(pv);
    }
    const row = newCommandePieceRow({
      nom: p.nom || '', ref: p.ref || '',
      prixConseille: conseille, baseMarge: 'conseille',
      statutClient: p.statutClient || 'acceptee', motifRefus: p.motifRefus || ''
    });
    if(!refusee && !coutPlace && coutTotal > 0){ row.prixHt = String(coutTotal); row.tva = 0; coutPlace = true; }
    return row;
  });
}

function newCommandePieceRow(prefill){
  return Object.assign({
    id: 'cp' + Date.now() + Math.random().toString(36).slice(2,7),
    nom: '', ref: '',
    prixHt: '', tva: 20,     // toujours saisis → donnent le coût réel (TTC), utilisé pour le CA/stats
    prixConseille: '',       // toujours saisi, facultatif
    baseMarge: 'ttc',        // 'ttc' = marge sur le coût réel, 'conseille' = marge sur le prix conseillé — détermine le prix facturé au client
    statutClient: 'acceptee', // 'acceptee' ou 'refusee' — la pièce reste dans le CR mais n'est pas facturée si refusée
    motifRefus: ''
  }, prefill || {});
}

// Coût réel de la pièce (TTC, sans marge) — toujours basé sur HT+TVA, utilisé pour le CA/stats
// Accepte la virgule comme séparateur décimal (usage français), en plus du point
function parseNumFr(str){
  if(str === null || str === undefined) return NaN;
  return parseFloat(String(str).replace(',', '.'));
}

function coutReelLigne(row){
  const ht = parseNumFr(row.prixHt) || 0;
  const tva = parseNumFr(row.tva);
  return ht * (1 + (isNaN(tva) ? 20 : tva) / 100);
}

// Base sur laquelle la marge est appliquée pour obtenir le prix facturé au client
function baseMargeLigne(row){
  return row.baseMarge === 'conseille' ? (parseNumFr(row.prixConseille) || 0) : coutReelLigne(row);
}

function renderCommandePieceRows(){
  const container = document.getElementById('commande-piece-rows');
  if(!container) return;
  container.innerHTML = commandePieceRows.map((row, i) => `
    <div class="cp-row" data-row-id="${row.id}" style="display:flex;gap:0.5rem;margin-bottom:0.9rem;align-items:flex-start;padding-bottom:0.6rem;border-bottom:1px solid var(--border);">
      <div style="flex:1;">
        <input type="text" class="cp-row-nom" placeholder="Désignation" value="${escapeHtml(row.nom)}"
          style="width:100%;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.9rem;box-sizing:border-box;margin-bottom:0.4rem;">
        <input type="text" class="cp-row-ref" placeholder="Référence (optionnel)" value="${escapeHtml(row.ref||'')}"
          style="width:100%;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.9rem;box-sizing:border-box;margin-bottom:0.6rem;">

        <label style="font-size:0.78rem;color:var(--text-muted);display:block;margin-bottom:0.3rem;">Prix réellement payé</label>
        <div style="display:flex;gap:0.4rem;margin-bottom:0.3rem;">
          <input type="text" inputmode="decimal" class="cp-row-prix-ht" placeholder="Prix HT (€)" value="${row.prixHt}"
            style="flex:1;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.9rem;box-sizing:border-box;">
          <input type="text" inputmode="decimal" class="cp-row-tva" placeholder="TVA %" value="${row.tva}"
            style="width:80px;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.9rem;box-sizing:border-box;">
        </div>
        <div class="cp-row-cout-reel-preview" style="font-size:0.78rem;color:var(--text-muted);margin-bottom:0.7rem;">→ Coût réel (TTC) : <strong>${coutReelLigne(row).toFixed(2)} €</strong></div>

        <label style="font-size:0.78rem;color:var(--text-muted);display:block;margin-bottom:0.3rem;">Prix de vente conseillé <span style="opacity:0.7;">(facultatif)</span></label>
        <input type="text" inputmode="decimal" class="cp-row-conseille" placeholder="Prix conseillé (€)" value="${row.prixConseille}"
          style="width:100%;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.9rem;box-sizing:border-box;margin-bottom:0.6rem;">

        <label style="font-size:0.78rem;color:var(--text-muted);display:block;margin-bottom:0.3rem;">Ma marge s'applique sur :</label>
        <div style="display:flex;gap:0.4rem;">
          <button type="button" class="cp-row-base-btn" data-base="ttc" style="flex:1;padding:0.4rem;border-radius:8px;border:1px solid ${row.baseMarge==='ttc'?'var(--orange)':'var(--border)'};background:${row.baseMarge==='ttc'?'rgba(245,166,35,0.12)':'transparent'};color:${row.baseMarge==='ttc'?'var(--orange)':'var(--text-muted)'};font-size:0.78rem;cursor:pointer;">Coût réel (TTC)</button>
          <button type="button" class="cp-row-base-btn" data-base="conseille" style="flex:1;padding:0.4rem;border-radius:8px;border:1px solid ${row.baseMarge==='conseille'?'var(--orange)':'var(--border)'};background:${row.baseMarge==='conseille'?'rgba(245,166,35,0.12)':'transparent'};color:${row.baseMarge==='conseille'?'var(--orange)':'var(--text-muted)'};font-size:0.78rem;cursor:pointer;">Prix conseillé</button>
        </div>
        <div class="cp-row-facture-preview" style="font-size:0.78rem;color:var(--text-muted);margin-top:0.4rem;">→ Prix facturé au client : <strong>${(baseMargeLigne(row) > 0 ? calculerPrixVente(baseMargeLigne(row), 0) : 0).toFixed(2)} €</strong></div>

        <label style="font-size:0.78rem;color:var(--text-muted);display:block;margin-top:0.7rem;margin-bottom:0.3rem;">Cette pièce est :</label>
        <div style="display:flex;gap:0.4rem;">
          <button type="button" class="cp-row-statut-btn" data-statut="acceptee" style="flex:1;padding:0.4rem;border-radius:8px;border:1px solid ${row.statutClient==='acceptee'?'var(--green,#3fbf6f)':'var(--border)'};background:${row.statutClient==='acceptee'?'rgba(63,191,111,0.12)':'transparent'};color:${row.statutClient==='acceptee'?'var(--green,#3fbf6f)':'var(--text-muted)'};font-size:0.78rem;cursor:pointer;">Acceptée</button>
          <button type="button" class="cp-row-statut-btn" data-statut="refusee" style="flex:1;padding:0.4rem;border-radius:8px;border:1px solid ${row.statutClient==='refusee'?'#e05252':'var(--border)'};background:${row.statutClient==='refusee'?'rgba(224,82,82,0.12)':'transparent'};color:${row.statutClient==='refusee'?'#e05252':'var(--text-muted)'};font-size:0.78rem;cursor:pointer;">Refusée par le client</button>
        </div>
        ${row.statutClient === 'refusee' ? `
          <input type="text" class="cp-row-motif" placeholder="Motif du refus (facultatif) : ex. trop cher…" value="${escapeHtml(row.motifRefus||'')}"
            style="width:100%;padding:0.5rem 0.6rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.85rem;box-sizing:border-box;margin-top:0.5rem;">
          <div style="font-size:0.75rem;color:#e05252;margin-top:0.35rem;">Cette pièce ne sera pas comptée dans le montant facturé au client.</div>
        ` : ''}
      </div>
      ${commandePieceRows.length > 1 ? `<button type="button" class="cp-row-remove btn btn-outline" style="padding:0.5rem 0.7rem;color:var(--red,#e05252);">✕</button>` : ''}
    </div>`).join('');

  container.querySelectorAll('.cp-row').forEach(rowEl => {
    const id = rowEl.dataset.rowId;
    const row = commandePieceRows.find(r => r.id === id);
    rowEl.querySelector('.cp-row-nom').addEventListener('input', e => { row.nom = e.target.value; recalculerPrixPiece(); });
    rowEl.querySelector('.cp-row-ref').addEventListener('input', e => { row.ref = e.target.value; recalculerPrixPiece(); });
    function majApercusLigne(){
      rowEl.querySelector('.cp-row-cout-reel-preview').innerHTML = `→ Coût réel (TTC) : <strong>${coutReelLigne(row).toFixed(2)} €</strong>`;
      rowEl.querySelector('.cp-row-facture-preview').innerHTML = `→ Prix facturé au client : <strong>${(baseMargeLigne(row) > 0 ? calculerPrixVente(baseMargeLigne(row), 0) : 0).toFixed(2)} €</strong>`;
    }
    rowEl.querySelector('.cp-row-prix-ht').addEventListener('input', e => { row.prixHt = e.target.value; majApercusLigne(); recalculerPrixPiece(); });
    rowEl.querySelector('.cp-row-tva').addEventListener('input', e => { row.tva = e.target.value; majApercusLigne(); recalculerPrixPiece(); });
    rowEl.querySelector('.cp-row-conseille').addEventListener('input', e => { row.prixConseille = e.target.value; majApercusLigne(); recalculerPrixPiece(); });
    rowEl.querySelectorAll('.cp-row-base-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        row.baseMarge = btn.dataset.base;
        renderCommandePieceRows();
        recalculerPrixPiece();
      });
    });
    rowEl.querySelectorAll('.cp-row-statut-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        row.statutClient = btn.dataset.statut;
        renderCommandePieceRows();
        recalculerPrixPiece();
      });
    });
    rowEl.querySelector('.cp-row-motif')?.addEventListener('input', e => { row.motifRefus = e.target.value; recalculerPrixPiece(); });
    rowEl.querySelector('.cp-row-remove')?.addEventListener('click', () => {
      commandePieceRows = commandePieceRows.filter(r => r.id !== id);
      renderCommandePieceRows();
      recalculerPrixPiece();
    });
  });
}

document.getElementById('commande-piece-add-row-btn').addEventListener('click', () => {
  commandePieceRows.push(newCommandePieceRow());
  renderCommandePieceRows();
});

function recalculerPrixPiece(){
  const tarifs = (_agendaConfigCache && _agendaConfigCache.tarifsLivraison && _agendaConfigCache.tarifsLivraison.length)
    ? _agendaConfigCache.tarifsLivraison
    : defaultTarifsLivraison();
  const idxLivraison = parseInt(document.getElementById('f-livraison').value, 10);
  const livraison = tarifs[idxLivraison] ? (parseFloat(tarifs[idxLivraison].prix) || 0) : (tarifs[0] ? tarifs[0].prix : 10);
  const validRows = commandePieceRows.filter(r => r.nom.trim() || coutReelLigne(r) > 0 || parseFloat(r.prixConseille) > 0);
  // Les pièces refusées par le client restent dans le CR (traçabilité) mais ne sont
  // comptées ni dans le coût réel (CA), ni dans le montant facturé.
  const rowsFacturables = validRows.filter(r => r.statutClient !== 'refusee');

  const totalFournisseur = rowsFacturables.reduce((s,r) => s + coutReelLigne(r), 0);
  const totalFacture = rowsFacturables.reduce((s,r) => {
    const base = baseMargeLigne(r);
    return s + (base > 0 ? calculerPrixVente(base, 0) : 0);
  }, 0) + (totalFournisseur > 0 ? livraison : 0);

  document.getElementById('f-prix-fournisseur').value = totalFournisseur > 0 ? totalFournisseur.toFixed(2) : '';
  document.getElementById('f-piece-cout').value = totalFacture > 0 ? totalFacture.toFixed(2) : '';
  document.getElementById('f-cout-pieces').value = totalFacture > 0 ? totalFacture.toFixed(2) : '';
  document.getElementById('f-piece-desc').value = validRows
    .map(r => r.nom.trim() ? (cleanNom(r.nom) + (r.ref && r.ref.trim() ? ` (Réf. ${cleanRef(r.ref)})` : '') + (r.statutClient === 'refusee' ? ' [refusée par le client]' : '')) : '')
    .filter(Boolean).join(', ');
  document.getElementById('f-pieces-commandees-json').value = JSON.stringify(
    validRows.filter(r => r.nom.trim()).map(r => {
      const base = baseMargeLigne(r);
      return {
        nom: cleanNom(r.nom), ref: cleanRef(r.ref),
        prixVente: (r.statutClient !== 'refusee' && base > 0) ? calculerPrixVente(base, 0) : 0,
        statutClient: r.statutClient || 'acceptee',
        motifRefus: r.motifRefus || '',
        // Détail de la ligne, pour la retrouver à l'identique quand on rouvre le dossier
        prixHt: r.prixHt, tva: r.tva, prixConseille: r.prixConseille, baseMarge: r.baseMarge
      };
    })
  );
  recalcTotal();
}

document.getElementById('f-livraison').addEventListener('change', recalculerPrixPiece);


// ---------- Signature ----------
let signatureData = null;

function getPos(canvasEl, e){
  const rect = canvasEl.getBoundingClientRect();
  if(e.touches){
    return {x:(e.touches[0].clientX - rect.left), y:(e.touches[0].clientY - rect.top)};
  }
  return {x:(e.clientX - rect.left), y:(e.clientY - rect.top)};
}

function attachDrawing(canvasEl, getCtx, onDrawStart){
  let isDrawing = false;
  function start(e){ isDrawing = true; if(onDrawStart) onDrawStart(); const p = getPos(canvasEl, e); const c = getCtx(); c.beginPath(); c.moveTo(p.x,p.y); e.preventDefault(); }
  function move(e){ if(!isDrawing) return; const p = getPos(canvasEl, e); const c = getCtx(); c.lineTo(p.x,p.y); c.stroke(); e.preventDefault(); }
  function end(){ isDrawing = false; }
  canvasEl.addEventListener('mousedown', start);
  canvasEl.addEventListener('mousemove', move);
  canvasEl.addEventListener('mouseup', end);
  canvasEl.addEventListener('mouseleave', end);
  canvasEl.addEventListener('touchstart', start, {passive:false});
  canvasEl.addEventListener('touchmove', move, {passive:false});
  canvasEl.addEventListener('touchend', end);
}

function updateSigPreview(){
  const img = document.getElementById('sig-preview-img');
  const empty = document.getElementById('sig-preview-empty');
  const clearBtn = document.getElementById('clear-sig');
  if(signatureData){
    img.src = signatureData;
    img.style.display = 'block';
    empty.style.display = 'none';
    clearBtn.style.display = 'inline-block';
    document.getElementById('fullscreen-sig').textContent = 'Modifier la signature';
  } else {
    img.src = '';
    img.style.display = 'none';
    empty.style.display = 'block';
    clearBtn.style.display = 'none';
    document.getElementById('fullscreen-sig').textContent = 'Faire signer le client';
  }
}

document.getElementById('clear-sig').addEventListener('click', () => {
  signatureData = null;
  updateSigPreview();
});

// ---------- Signature plein écran (paysage obligatoire) ----------
const sigOverlay = document.getElementById('sig-overlay');
const canvasFs = document.getElementById('signature-pad-fs');
const ctxFs = canvasFs.getContext('2d');
const sigRotateMsg = document.getElementById('sig-rotate-msg');
let fsCanvasReady = false;

function isLandscape(){
  return window.innerWidth > window.innerHeight;
}

function setupFsCanvas(){
  const ratio = window.devicePixelRatio || 1;
  const rect = canvasFs.getBoundingClientRect();
  if(rect.width === 0 || rect.height === 0) return;
  canvasFs.width = rect.width * ratio;
  canvasFs.height = rect.height * ratio;
  const c = canvasFs.getContext('2d');
  c.scale(ratio, ratio);
  c.strokeStyle = '#0d1b2a';
  c.lineWidth = 3;
  c.lineCap = 'round';
  if(signatureData){
    const img = new Image();
    img.onload = () => c.drawImage(img, 0, 0, rect.width, rect.height);
    img.src = signatureData;
  }
  fsCanvasReady = true;
}

function refreshOrientationView(){
  if(sigOverlay.style.display !== 'flex') return;
  if(isLandscape()){
    canvasFs.style.display = 'block';
    sigRotateMsg.style.display = 'none';
    setTimeout(setupFsCanvas, 50);
  } else {
    canvasFs.style.display = 'none';
    sigRotateMsg.style.display = 'flex';
    fsCanvasReady = false;
  }
}

attachDrawing(canvasFs, () => canvasFs.getContext('2d'));

window.addEventListener('resize', refreshOrientationView);
window.addEventListener('orientationchange', refreshOrientationView);

document.getElementById('fullscreen-sig').addEventListener('click', async () => {
  sigOverlay.style.display = 'flex';
  // Tentative de passage en plein écran + verrouillage paysage (selon support navigateur)
  try{
    // Plein écran navigateur retiré : il affichait le message « faites glisser pour quitter le plein écran »
    if(screen.orientation && screen.orientation.lock){
      await screen.orientation.lock('landscape');
    }
  }catch(e){
    // Verrouillage non supporté : on affiche le message de rotation si besoin
  }
  refreshOrientationView();
});

document.getElementById('clear-sig-fs').addEventListener('click', () => {
  const c = canvasFs.getContext('2d');
  c.clearRect(0,0,canvasFs.width,canvasFs.height);
});

async function closeSigOverlay(){
  sigOverlay.style.display = 'none';
  try{
    if(screen.orientation && screen.orientation.unlock){
      screen.orientation.unlock();
    }
    if(document.fullscreenElement){
      await document.exitFullscreen();
    }
  }catch(e){}
}

document.getElementById('cancel-sig-fs').addEventListener('click', () => {
  window._quickSignReportId = null;
  closeSigOverlay();
});

document.getElementById('validate-sig-fs').addEventListener('click', async () => {
  if(!fsCanvasReady){
    window._quickSignReportId = null;
    closeSigOverlay();
    return;
  }
  const dataUrl = canvasFs.toDataURL('image/png');

  if(window._quickSignReportId){
    const reportId = window._quickSignReportId;
    window._quickSignReportId = null;
    closeSigOverlay();
    try{
      const { error } = await sb.from(TABLE).update({ signature: dataUrl }).eq('app_id', reportId);
      if(error) throw error;
      const idx = reports.findIndex(rep => rep.id === reportId);
      if(idx !== -1) reports[idx].signature = dataUrl;
      if(currentDetailReport && currentDetailReport.id === reportId) currentDetailReport.signature = dataUrl;
      showToast('Signature enregistrée');
      if(currentDetailReport && currentDetailReport.id === reportId) showDetail(currentDetailReport);
    }catch(e){
      console.error('Erreur enregistrement signature :', e);
      showToast('Échec de l\'enregistrement de la signature', true);
    }
    return;
  }

  signatureData = dataUrl;
  updateSigPreview();
  closeSigOverlay();
});



// ---------- Photos ----------
const MAX_PHOTOS = 10;
let photos = [];

function renderPhotos(){
  const grid = document.getElementById('photo-grid');
  grid.innerHTML = '';
  photos.forEach((src, idx) => {
    const div = document.createElement('div');
    div.className = 'photo-thumb';
    div.innerHTML = `<img src="${src}" alt="Photo ${idx+1}"><button class="remove-photo" data-idx="${idx}" aria-label="Supprimer">×</button>`;
    grid.appendChild(div);
  });
  grid.querySelectorAll('.remove-photo').forEach(btn => {
    btn.addEventListener('click', () => {
      photos.splice(parseInt(btn.dataset.idx), 1);
      renderPhotos();
    });
  });
  const addLabel = document.querySelector('label[for="photo-input"]');
  if(addLabel){
    addLabel.style.opacity = photos.length >= MAX_PHOTOS ? '0.4' : '1';
    addLabel.style.pointerEvents = photos.length >= MAX_PHOTOS ? 'none' : 'auto';
  }
}

function resizeImage(file, maxDim = 1200, quality = 0.75){
  return new Promise((resolve, reject) => {
    const img = new Image();
    const reader = new FileReader();
    reader.onload = () => {
      img.onload = () => {
        let { width, height } = img;
        if(width > height && width > maxDim){
          height = Math.round(height * (maxDim / width));
          width = maxDim;
        } else if(height > maxDim){
          width = Math.round(width * (maxDim / height));
          height = maxDim;
        }
        const canvasEl = document.createElement('canvas');
        canvasEl.width = width;
        canvasEl.height = height;
        const cctx = canvasEl.getContext('2d');
        cctx.drawImage(img, 0, 0, width, height);
        resolve(canvasEl.toDataURL('image/jpeg', quality));
      };
      img.onerror = reject;
      img.src = reader.result;
    };
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

document.getElementById('photo-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files);
  const remaining = MAX_PHOTOS - photos.length;
  if(remaining <= 0){
    showToast('Limite de 10 photos atteinte', true);
    e.target.value = '';
    return;
  }
  const toProcess = files.slice(0, remaining);
  for(const file of toProcess){
    try{
      const dataUrl = await resizeImage(file);
      photos.push(dataUrl);
    }catch(err){}
  }
  if(files.length > remaining){
    showToast(`Limite de ${MAX_PHOTOS} photos : seules ${remaining} ont été ajoutées`, true);
  }
  renderPhotos();
  e.target.value = '';
});


// ---------- Photo plaque signalétique ----------
let plaquePhoto = null;

function renderPlaqueThumb(){
  const wrap = document.getElementById('plaque-thumb-wrap');
  const img = document.getElementById('plaque-thumb-img');
  const analyzeBtn = document.getElementById('plaque-analyze-btn');
  if(plaquePhoto){
    img.src = plaquePhoto;
    wrap.style.display = 'block';
    analyzeBtn.style.display = 'inline-flex';
  } else {
    img.src = '';
    wrap.style.display = 'none';
    analyzeBtn.style.display = 'none';
  }
  document.getElementById('plaque-analyze-status').style.display = 'none';
}

document.getElementById('plaque-input').addEventListener('change', async (e) => {
  const file = e.target.files[0];
  if(!file) return;
  try{
    plaquePhoto = await resizeImage(file);
    renderPlaqueThumb();
  }catch(err){
    console.error('Erreur chargement photo plaque :', err);
    const reader = new FileReader();
    reader.onload = () => {
      plaquePhoto = reader.result;
      renderPlaqueThumb();
    };
    reader.readAsDataURL(file);
  }
  e.target.value = '';
});

document.getElementById('remove-plaque').addEventListener('click', () => {
  plaquePhoto = null;
  renderPlaqueThumb();
});

document.getElementById('plaque-analyze-btn').addEventListener('click', async () => {
  if(!plaquePhoto) return;
  const btn = document.getElementById('plaque-analyze-btn');
  const status = document.getElementById('plaque-analyze-status');
  btn.disabled = true;
  btn.textContent = 'Analyse…';
  status.style.display = 'block';
  status.style.color = 'var(--text-muted)';
  status.textContent = 'Analyse de la plaque en cours…';
  try{
    const base64Data = plaquePhoto.split(',')[1];
    const mediaType  = plaquePhoto.split(';')[0].split(':')[1];

    const { data, error } = await sb.functions.invoke('analyze-plaque', {
      body: { image_base64: base64Data, media_type: mediaType }
    });
    if(error) throw error;

    if(data.marque)       document.getElementById('f-marque').value = data.marque;
    if(data.modele)       document.getElementById('f-modele').value = data.modele;
    if(data.numero_serie) document.getElementById('f-serie').value  = data.numero_serie;

    const filled = [data.marque, data.modele, data.numero_serie].filter(Boolean).length;
    status.textContent = filled > 0 ? `${filled} champ${filled>1?'s':''} rempli${filled>1?'s':''}` : 'Aucune info détectée — vérifiez la photo';
    status.style.color = filled > 0 ? '#4caf50' : 'var(--orange)';
    showToast(filled > 0 ? 'Plaque analysée' : 'Aucune info détectée', filled === 0);
  }catch(e){
    console.error('Erreur analyse plaque :', e);
    status.textContent = 'Erreur analyse — vérifiez la photo ou réessayez';
    status.style.color = '#e0584f';
    showToast('Erreur analyse plaque', true);
  }
  btn.disabled = false;
  btn.textContent = 'Analyser la plaque';
});


const fieldIds = [
  'f-date','f-heure','f-technicien','f-nom','f-prenom','f-adresse','f-adresse2','f-cp','f-ville','f-tel','f-email','f-type-client','f-entreprise-nom','f-entreprise-siret',
  'f-appareil','f-marque','f-modele','f-serie','f-age',
  'f-panne','f-diagnostic','f-travaux','f-statut','f-duree','f-evenement-type','f-evenement-details',
  'f-piece-desc','f-pieces-commandees-json','f-prix-fournisseur','f-livraison','f-piece-cout',
  'f-cout-mo','f-cout-pieces','f-cout-deplacement','f-remise-valeur','f-remise-type','f-cout-total','f-reste-encaisser',
  'f-paiement-statut','f-acompte-montant','f-paiement-moyen','f-paiement-especes','f-paiement-carte',
  'f-notes'
];
const checkboxIds = ['f-besoin-piece','f-commande-piece','f-garantie','f-conseils-entretien','f-evenement-exterieur','f-devis-a-faire'];

function updateEmailBtnVisibility(){
  const statut = document.getElementById('f-statut').value;
  const emailBtn = document.getElementById('email-btn');
  if(emailBtn) emailBtn.style.display = ['Terminée','Non_reparable'].includes(statut) ? 'inline-flex' : 'none';
}
document.getElementById('f-statut').addEventListener('change', updateEmailBtnVisibility);
// « Besoin pièce ? » activé -> statut « En devis » (et retour au statut précédent si on le désactive)
(function(){
  const bp = document.getElementById('f-besoin-piece'), st = document.getElementById('f-statut');
  if(!bp || !st) return;
  let avant = '';
  bp.addEventListener('change', () => {
    if(bp.checked){
      if(st.value !== 'En_devis'){ avant = st.value; st.value = 'En_devis'; st.dispatchEvent(new Event('change')); }
    } else if(st.value === 'En_devis'){
      st.value = (avant && avant !== 'En_devis') ? avant : 'Attente_piece';
      st.dispatchEvent(new Event('change'));
    }
  });
})();

function resetForm(){
  fieldIds.forEach(id => document.getElementById(id).value = '');
  checkboxIds.forEach(id => document.getElementById(id).checked = false);
  document.getElementById('evenement-type-field').style.display = 'none';
  document.getElementById('evenement-details-field').style.display = 'none';
  document.getElementById('f-appareil-autre').value = '';
  document.getElementById('f-appareil-autre').style.display = 'none';
  document.getElementById('f-date').value = todayISO();
  document.getElementById('f-heure').value = new Date().toTimeString().slice(0,5);
  document.getElementById('f-technicien').value = 'Jonathan';
  document.getElementById('f-statut').value = 'Attente_piece';
  document.getElementById('f-duree').value = '60';
  populerSelectLivraison();
  document.getElementById('f-livraison').value = '0';
  document.getElementById('f-paiement-statut').value = 'Non_paye';
  document.getElementById('f-paiement-statut').disabled = false;
  document.getElementById('f-reste-encaisser').value = '0.00';
  document.getElementById('f-remise-valeur').value = '';
  document.getElementById('f-remise-type').value = 'eur';
  document.getElementById('commande-piece-fields').style.display = 'none';
  document.getElementById('acompte-field').style.display = 'none';
  document.getElementById('paiement-mixte-fields').style.display = 'none';
  const toggleCommandeBtn = document.getElementById('toggle-commande-piece-btn');
  toggleCommandeBtn.classList.remove('btn-secondary');
  toggleCommandeBtn.classList.add('btn-outline');
  // delete-btn supprimé
  signatureData = null;
  updateSigPreview();
  photos = [];
  renderPhotos();
  plaquePhoto = null;
  renderPlaqueThumb();
  selectedStockPieces = [];
  renderStockPiecesSelectedList();
  commandePieceRows = [];
  renderCommandePieceRows();
  prestationRows = [];
  renderPrestationRows();
  currentId = null;
  document.getElementById('ref-display').textContent = generateRef();
  applyTerminerStyle(document.getElementById('email-btn'), { documents_envoyes: false });
  updateEmailBtnVisibility();
}

async function loadIntoForm(report){
  await ensureFullReportLoaded(report);
  currentId = report.id;
  document.getElementById('ref-display').textContent = report.ref;
  applyTerminerStyle(document.getElementById('email-btn'), report);
  populerSelectLivraison();
  fieldIds.forEach(id => {
    const key = id.replace('f-','');
    document.getElementById(id).value = report[key] !== undefined ? report[key] : '';
  });
  checkboxIds.forEach(id => {
    const key = id.replace('f-','');
    document.getElementById(id).checked = !!report[key];
  });
  document.getElementById('evenement-type-field').style.display = report['evenement-exterieur'] ? 'block' : 'none';
  document.getElementById('evenement-details-field').style.display = report['evenement-exterieur'] ? 'block' : 'none';
  setAppareilValue(document.getElementById('f-appareil'), document.getElementById('f-appareil-autre'), report.appareil);
  autoFillMainOeuvre(document.getElementById('f-appareil').value);
  // Rétrocompatibilité : anciens dossiers avec pièce déjà commandée/en stock mais sans la case "besoin-piece"
  if(report['commande-piece'] || report.stockPiece || (Array.isArray(report.stockPieces) && report.stockPieces.length)){
    document.getElementById('f-besoin-piece').checked = true;
  }
  document.getElementById('commande-piece-fields').style.display = report['commande-piece'] ? 'block' : 'none';
  // Rétrocompatibilité : anciens CR n'ont qu'une désignation/prix agrégés, pas de lignes détaillées
  if(Array.isArray(report.piecesCommandees) && report.piecesCommandees.length){
    commandePieceRows = eclaterLignesFusionnees(restaurerLignesPiecesCommandees(report));
  } else if(report['piece-desc'] || report['prix-fournisseur']){
    commandePieceRows = eclaterLignesFusionnees([newCommandePieceRow({ nom: report['piece-desc'] || '', prixConseille: report['prix-fournisseur'] || '', baseMarge: 'conseille' })]);
  } else {
    commandePieceRows = [];
  }
  renderCommandePieceRows();
  prestationRows = prestationsDe(report).map(p => ({ libelle: p.libelle || '', prix: p.prix, cout: p.cout || '' }));
  renderPrestationRows();
  document.getElementById('acompte-field').style.display = (report['paiement-statut'] === 'Acompte') ? 'block' : 'none';
  document.getElementById('paiement-mixte-fields').style.display = (report['paiement-moyen'] === 'Mixte') ? 'grid' : 'none';
  // delete-btn supprimé
  signatureData = report.signature || null;
  updateSigPreview();
  photos = Array.isArray(report.photos) ? report.photos.slice(0, MAX_PHOTOS) : [];
  renderPhotos();
  plaquePhoto = report.plaquePhoto || null;
  renderPlaqueThumb();
  // Rétrocompatibilité : anciens dossiers avec une seule pièce stockée (objet) au lieu d'un tableau
  if(Array.isArray(report.stockPieces)){
    selectedStockPieces = report.stockPieces;
  } else if(report.stockPiece){
    selectedStockPieces = [report.stockPiece];
  } else {
    selectedStockPieces = [];
  }
  renderStockPiecesSelectedList();
  const commandeActive = !!report['commande-piece'];
  document.getElementById('f-commande-piece').checked = commandeActive;
  document.getElementById('commande-piece-fields').style.display = commandeActive ? 'block' : 'none';
  document.getElementById('toggle-commande-piece-btn').classList.toggle('btn-secondary', commandeActive);
  document.getElementById('toggle-commande-piece-btn').classList.toggle('btn-outline', !commandeActive);
  document.getElementById('f-paiement-statut').disabled = !!report.garantie;
  updateEmailBtnVisibility();
}

function collectFormData(){
  const data = {};
  fieldIds.forEach(id => {
    const key = id.replace('f-','');
    data[key] = document.getElementById(id).value;
  });
  checkboxIds.forEach(id => {
    const key = id.replace('f-','');
    data[key] = document.getElementById(id).checked;
  });
  // Si "Autre" est sélectionné, le texte précisé devient la vraie valeur de l'appareil
  // (plus lisible partout ailleurs dans l'app — listes, PDF, stats — qu'un simple "Autre")
  if(data.appareil === 'Autre'){
    const autre = document.getElementById('f-appareil-autre').value.trim();
    if(autre) data.appareil = autre;
  }
  data.ref = document.getElementById('ref-display').textContent;
  data.photos = photos.slice(0, MAX_PHOTOS);
  data.plaquePhoto = plaquePhoto;
  data.signature = signatureData || null;
  data.stockPieces = selectedStockPieces.slice();
  data.prestations = prestationRows.filter(p => (parseFloat(p.prix) || 0) > 0).map(p => ({ libelle: (p.libelle || '').trim(), prix: parseFloat(p.prix) || 0, cout: parseFloat(p.cout) || 0 }));
  // Reconstituer le tableau structuré des pièces commandées en mémoire dès maintenant
  // (sinon il ne se recompose qu'après un rechargement depuis Supabase, et un devis/facture
  // généré dans la foulée retombe sur le texte combiné en une seule ligne).
  try{
    data.piecesCommandees = data['pieces-commandees-json'] ? JSON.parse(data['pieces-commandees-json']) : [];
  }catch(e){
    data.piecesCommandees = [];
  }
  return data;
}

// ---------- Sauvegarde ----------
async function saveCurrentReport(){
  const data = collectFormData();
  if(!data.nom && !data.prenom){
    showToast('Merci de renseigner au moins le nom du client', true);
    return null;
  }
  if(window._creatingFromRdvAppId){
    data.rdv_app_id = window._creatingFromRdvAppId;
    window._creatingFromRdvAppId = null;
  }
  if(window._creatingFromDepotAppId){
    data.depot_app_id = window._creatingFromDepotAppId;
    window._creatingFromDepotAppId = null;
  }
  if(window._creatingSavParentAppId){
    data.is_sav = true;
    data.parent_app_id = window._creatingSavParentAppId;
    data.sav_raison = window._creatingSavRaison || '';
    data.sav_probleme = window._creatingSavProbleme || '';
    window._creatingSavParentAppId = null;
    window._creatingSavRaison = null;
    window._creatingSavProbleme = null;
  }
  if(currentId){
    const idx = reports.findIndex(r => r.id === currentId);
    const ancien = reports[idx] || {};
    data.id = currentId;
    delete data._isDraft;
    // Préserver les métadonnées de liaison (RDV, dossier, SAV) si cet enregistrement-ci
    // ne les redéfinit pas lui-même — évite qu'un 2e "Enregistrer"/"Terminer et envoyer"
    // efface le lien posé lors du tout premier enregistrement.
    if(data.rdv_app_id === undefined) data.rdv_app_id = ancien.rdv_app_id || null;
    if(data.depot_app_id === undefined) data.depot_app_id = ancien.depot_app_id || null;
    if(data.dossier_id === undefined) data.dossier_id = ancien.dossier_id || null;
    if(data.is_sav === undefined) data.is_sav = ancien.is_sav || false;
    if(data.parent_app_id === undefined) data.parent_app_id = ancien.parent_app_id || null;
    if(data.sav_raison === undefined) data.sav_raison = ancien.sav_raison || '';
    if(data.sav_probleme === undefined) data.sav_probleme = ancien.sav_probleme || '';
    // Idem pour tout champ que seul "Suivi du dossier" renseigne (pas dans le formulaire principal) —
    // un enregistrement classique du CR ne doit jamais effacer ce qui a été réglé de ce côté-là.
    if(data['facture-creee'] === undefined) data['facture-creee'] = ancien['facture-creee'] || false;
    if(data.complements === undefined) data.complements = ancien.complements || [];
    if(data['exclu-impaye'] === undefined) data['exclu-impaye'] = ancien['exclu-impaye'] || false;
    if(data['dossier-assurance'] === undefined) data['dossier-assurance'] = ancien['dossier-assurance'] || false;
    if(data['tel-interlocuteur'] === undefined) data['tel-interlocuteur'] = ancien['tel-interlocuteur'] || '';
    if(data['piece-suivi-statut'] === undefined) data['piece-suivi-statut'] = ancien['piece-suivi-statut'] || null;
    if(data.documents_envoyes === undefined) data.documents_envoyes = ancien.documents_envoyes || false;
    reports[idx] = data;
    if(currentDetailReport && currentDetailReport.id === data.id){
      currentDetailReport = data;
    }
  } else {
    data.id = 'r_' + Date.now();
    currentId = data.id;
    delete data._isDraft;
    reports.unshift(data);
    // delete-btn supprimé
  }
  // localStorage désactivé — données dans Supabase

  // Créer ou lier le client automatiquement
  const clientSearchInput = document.getElementById('f-client-search');
  const preselectedClientId = clientSearchInput && clientSearchInput.dataset.selectedClientId;
  if(preselectedClientId){
    data.client_id = preselectedClientId;
  } else {
    data.client_id = await findOrCreateClient(data.nom, data.prenom, data.tel, data.email, data.adresse, data.cp, data.ville);
  }
  if(clientSearchInput){ clientSearchInput.value = ''; delete clientSearchInput.dataset.selectedClientId; }

  // Lier au dossier si créé via nouveau dossier
  if(window._currentDossierAppId){
    data.dossier_id = window._currentDossierAppId;
    if(!data.client_id && window._currentDossierClientId) data.client_id = window._currentDossierClientId;
    window._currentDossierAppId = null;
    window._currentDossierClientId = null;
  } else if(!data.dossier_id){
    // CR créé directement, et pas de dossier déjà connu à préserver → en créer un automatiquement
    const autoDosId = 'dos_' + Date.now();
    try{
      await sb.from(DOSSIERS_TABLE).insert({
        app_id: autoDosId,
        client_id: data.client_id || null,
        date: data.date || todayISO(),
        technicien: data.technicien || 'Jonathan'
      });
      data.dossier_id = autoDosId;
    }catch(e){ console.error('Erreur création dossier auto :', e); }
  }

  await saveReportToSupabase(data);
  await consumeStockPiecesIfAny(data.stockPieces);
  clearDraft();
  return data;
}

// Après la sauvegarde d'un CR : passe au prochain appareil de la file (dossier multi-appareils) ou termine.
function avancerAppareilSuivantOuTerminer(){
  if(window._appareilsRestants && window._appareilsRestants.length){
    const next = window._appareilsRestants.shift();
    window._multiAppareilsIndex = (window._multiAppareilsIndex || 1) + 1;
    const total = window._dossierMultiAppareilsTotal || window._multiAppareilsIndex;
    const ci = window._multiAppareilsClientInfo || {};

    resetForm();
    clearDraft();
    document.getElementById('f-nom').value = ci.nom || '';
    document.getElementById('f-prenom').value = ci.prenom || '';
    document.getElementById('f-adresse').value = ci.adresse || '';
    document.getElementById('f-cp').value = ci.cp || '';
    document.getElementById('f-ville').value = ci.ville || '';
    document.getElementById('f-tel').value = ci.tel || '';
    document.getElementById('f-email').value = ci.email || '';
    document.getElementById('f-type-client').value = ci.type_client || 'particulier';
    document.getElementById('f-entreprise-nom').value = ci.entreprise_nom || '';
    document.getElementById('f-entreprise-siret').value = ci.entreprise_siret || '';
    document.getElementById('f-date').value = ci.date || todayISO();
    setAppareilValue(document.getElementById('f-appareil'), document.getElementById('f-appareil-autre'), next.appareil);
    autoFillMainOeuvre(document.getElementById('f-appareil').value);
    document.getElementById('f-marque').value = next.marque || '';
    document.getElementById('f-modele').value = next.modele || '';
    document.getElementById('f-panne').value = next.panne || '';
    window._currentDossierAppId = window._multiAppareilsDossierId;

    goToStep(1);
    showToast(`Appareil ${window._multiAppareilsIndex}/${total} : saisissez le diagnostic`);
    return true;
  }
  if(window._multiAppareilsDossierId){
    showToast('Dossier multi-appareils complet');
    window._multiAppareilsDossierId = null;
    window._multiAppareilsClientInfo = null;
    window._dossierMultiAppareilsTotal = null;
    window._multiAppareilsIndex = null;
  }
  return false;
}

document.getElementById('save-btn').addEventListener('click', async () => {
  const data = await saveCurrentReport();
  if(!data) return;
  showToast('Compte-rendu enregistré');
  avancerAppareilSuivantOuTerminer();
});

// Décrémente la quantité en stock d'une pièce consommée (jamais sous 0, jamais supprimée)
async function decrementStockQuantite(table, appId){
  const { data: current, error: fetchErr } = await sb.from(table).select('quantite').eq('app_id', appId).single();
  if(fetchErr) throw fetchErr;
  const nouvelleQte = Math.max(0, (current.quantite ?? 1) - 1);

  if(table === 'stock_pieces' && nouvelleQte === 0){
    // Pièce commandée entièrement consommée -> on supprime la fiche
    const { error } = await sb.from(table).delete().eq('app_id', appId);
    if(error) throw error;
    return;
  }

  const updates = { quantite: nouvelleQte };
  if(table === 'stock_embarque') updates.statut = nouvelleQte > 0 ? 'en_stock' : 'hors_stock';
  const { error } = await sb.from(table).update(updates).eq('app_id', appId);
  if(error) throw error;
}

// Met à jour/supprime les pièces de stock consommées par ce compte-rendu
async function consumeStockPiecesIfAny(stockPieces){
  if(!Array.isArray(stockPieces) || !stockPieces.length) return;
  for(const stockPiece of stockPieces){
    if(!stockPiece || !stockPiece.app_id) continue;
    try{
      if(stockPiece.type === 'embarque'){
        await decrementStockQuantite('stock_embarque', stockPiece.app_id);
      } else if(stockPiece.type === 'pieces'){
        await decrementStockQuantite('stock_pieces', stockPiece.app_id);
      }
    }catch(e){
      console.error('Erreur mise à jour stock après pose pièce :', e);
      showToast('CR enregistré, mais échec de la mise à jour du stock', true);
    }
  }
}

// ---------- Envoi SMS / Email ----------
function buildMessage(data){
  const dateFr = data.date ? new Date(data.date).toLocaleDateString('fr-FR') : '';
  return `Bonjour ${data.prenom||''} ${data.nom||''},\n\n` +
    `Voici le récapitulatif de notre intervention du ${dateFr} (réf. ${data.ref||''}) sur votre ${data.appareil||'appareil'}.\n\n` +
    `Travaux effectués : ${data.travaux||'—'}\n` +
    (data['commande-piece'] ? `Commande de pièce en cours : ${data['piece-desc']||'—'}\n` : '') +
    `\nLe compte-rendu complet (PDF) est joint séparément.\n\n` +
    `Cordialement,\nTechnik-Home\n07 59 70 54 97`;
}


document.getElementById('email-btn').addEventListener('click', async () => {
  const formData = collectFormData();
  if(!['Terminée','Non_reparable'].includes(formData.statut)){
    showToast('Le dossier doit être marqué "Terminée" avant de pouvoir envoyer', true);
    return;
  }
  // Signature du client obligatoire pour terminer un dossier (hors non-réparable, qui a son attestation signée)
  if(formData.statut === 'Terminée' && !signatureData){
    showToast('Signature du client obligatoire avant de terminer le dossier', true);
    try{ goToStep(8); }catch(e){}
    const sb8 = document.getElementById('fullscreen-sig');
    if(sb8) sb8.scrollIntoView({behavior:'smooth', block:'center'});
    return;
  }

  const btn = document.getElementById('email-btn');
  btn.disabled = true;
  btn.textContent = 'Enregistrement…';

  const data = await saveCurrentReport();
  btn.disabled = false;
  btn.textContent = 'Terminer et envoyer (CR + facture)';
  if(!data) return;

  showToast('Enregistré — envoi du compte-rendu et de la facture en arrière-plan');
  lancerEnvoiEnArrierePlan(data);
  avancerAppareilSuivantOuTerminer();
});


// delete-btn handler supprimé

// ---------- Liste ----------
function buildListItem(r){
  const item = document.createElement('div');
  item.className = 'list-item';
  const dateFmt = r.date ? new Date(r.date).toLocaleDateString('fr-FR') : '';
  const total = r['cout-total'] ? parseFloat(r['cout-total']).toFixed(2) + ' €' : '—';

  let payBadge = '';
  switch(r['paiement-statut']){
    case 'Paye_total': payBadge = '<span class="badge green">Payé</span>'; break;
    case 'Acompte': payBadge = '<span class="badge orange">Acompte</span>'; break;
    case 'Non_paye': payBadge = '<span class="badge red">Non payé</span>'; break;
    case 'Gratuit': payBadge = '<span class="badge green">Gratuit</span>'; break;
  }

  let pieceBadge = '';
  if((Array.isArray(r.piecesPosees) && r.piecesPosees.length) || r.pieceDeposeNom){
    pieceBadge = '<span class="badge green">Pièce posée</span>';
  } else if(r['commande-piece']){
    pieceBadge = '<span class="badge orange">Commande pièce</span>';
  } else if((Array.isArray(r.stockPieces) && r.stockPieces.length) || r.stockPiece){
    pieceBadge = '<span class="badge orange">Pièce stock à poser</span>';
  }

  const reste = parseFloat(r['reste-encaisser']) || 0;
  const resteBadge = reste > 0
    ? `<span class="badge red">Reste ${reste.toFixed(2)} €</span>`
    : '<span class="badge green">Payé</span>';

  let factureBadge = r['facture-creee']
    ? '<span class="badge green">Facture créée</span>'
    : '<span class="badge orange">Facture à créer</span>';

  let statutBadge = '';
  if(r._isDraft){
    statutBadge = '<span class="badge" style="background:rgba(245,166,35,0.18);color:#f5a623;border:1px solid #f5a623;">Brouillon</span>';
  } else {
    switch(r.statut){
      case 'Terminée':     statutBadge = '<span class="badge green">Terminé</span>'; break;
      case 'Non_reparable':statutBadge = '<span class="badge red">Irréparable</span>'; break;
      case 'Attente_piece':statutBadge = '<span class="badge orange">En attente</span>'; break;
      case 'En_devis':     statutBadge = '<span class="badge" style="background:rgba(79,140,255,0.15);color:#4f8cff;border:1px solid #4f8cff;">En devis</span>'; break;
      case 'archivé':      statutBadge = '<span class="badge" style="background:rgba(100,100,100,0.15);color:#888;border:1px solid #888;">Archivé</span>'; break;
      default: statutBadge = '<span class="badge orange">En cours</span>';
    }
  }
  const savBadge = (r.is_sav ? '<span class="badge red" style="font-size:0.7rem;">SAV</span>' : '') + (devisAFaire(r) ? '<span class="badge" style="background:rgba(245,166,35,0.18);color:#f5a623;border:1px solid #f5a623;font-size:0.7rem;margin-left:4px;">Devis à faire</span>' : '');
  const archiveDateFmt = r.statut === 'archivé' && r.date_archivage
    ? `<span style="font-size:0.75rem;color:var(--text-muted);"> · Archivé le ${new Date(r.date_archivage).toLocaleDateString('fr-FR')}</span>`
    : '';
  item.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;width:100%;">
      <div style="flex:1;min-width:0;">
        <div class="name">${escapeHtml(r.prenom||'')} ${escapeHtml(r.nom||'')} — ${escapeHtml(r.appareil||'Appareil non précisé')}</div>
        <div class="meta">${dateFmt}${r.ville ? ' · '+escapeHtml(r.ville) : ''}${archiveDateFmt}</div>
        <div style="display:flex;gap:0.3rem;flex-wrap:wrap;margin-top:0.3rem;">
          ${statutBadge}${savBadge}${pieceBadge ? ' '+pieceBadge : ''}
        </div>
      </div>
      <div style="text-align:right;flex-shrink:0;">
        <div style="font-weight:700;color:var(--orange);font-size:1rem;">${total}</div>
        <div style="margin-top:0.15rem;">${payBadge}</div>
        <div style="margin-top:0.1rem;">${resteBadge}</div>
        <div style="margin-top:0.1rem;">${factureBadge}</div>
      </div>
    </div>
  `;
  item.addEventListener('click', () => { showDetail(r); });
  return item;
}

function renderSectionTitle(text, color, toggleTargetId){
  const div = document.createElement('div');
  div.style.cssText = `font-size:0.78rem;font-weight:700;letter-spacing:0.08em;text-transform:uppercase;color:${color};padding:0.8rem 0 0.3rem;border-bottom:1px solid var(--border);margin-bottom:0.4rem;display:flex;justify-content:space-between;align-items:center;${toggleTargetId?'cursor:pointer;':''}`;
  div.innerHTML = `<span>${text}</span>${toggleTargetId ? '<span style="font-size:0.75rem;font-weight:400;opacity:0.7;">Afficher ▾</span>' : ''}`;
  if(toggleTargetId){
    div.addEventListener('click', () => {
      const ac = document.getElementById(toggleTargetId);
      if(!ac) return;
      const open = ac.style.display !== 'none';
      ac.style.display = open ? 'none' : 'block';
      div.querySelector('span:last-child').textContent = open ? 'Afficher ▾' : 'Masquer ▴';
    });
  }
  return div;
}

function renderList(){
  const container = document.getElementById('report-list');
  const emptyMsg = document.getElementById('empty-msg');
  const query = document.getElementById('search-input').value.toLowerCase().trim();

  const nbNonFactures = reports.filter(r =>
    !r._isDraft &&
    (r.statut === 'Terminée' || r.statut === 'Non_reparable') &&
    !r['facture-creee']
  ).length;
  const exportBtn = document.getElementById('export-non-factures-btn');
  if(exportBtn) exportBtn.textContent = `Export non facturés (${nbNonFactures})`;

  let filtered = reports;
  if(query){
    filtered = reports.filter(r => {
      const blob = [r.nom, r.prenom, r.ville, r.ref, r.appareil, r.marque].join(' ').toLowerCase();
      return blob.includes(query);
    });
  }

  container.innerHTML = '';
  if(filtered.length === 0){
    emptyMsg.style.display = 'block';
    emptyMsg.textContent = reports.length === 0
      ? 'Aucun compte-rendu enregistré pour le moment.'
      : 'Aucun résultat pour cette recherche.';
    return;
  }
  emptyMsg.style.display = 'none';

  // Grouper par dossier_id
  const dossierMap = {};
  filtered.forEach(r => {
    const did = r.dossier_id || ('solo_' + (r.app_id||r.id));
    if(!dossierMap[did]) dossierMap[did] = [];
    dossierMap[did].push(r);
  });

  const drafts = filtered.filter(r => r._isDraft === true);
  const EN_COURS_STATUTS = ['Attente_piece','En_devis','En cours'];
  const TERMINES_STATUTS = ['Terminée','Non_reparable'];

  // Construire des "groupes dossiers"
  const dossierItems = Object.values(dossierMap).map(rapports => {
    const first = rapports[0];
    // Statut global = le plus "en cours" parmi tous les appareils
    const hasArchive = rapports.every(r => r.statut === 'archivé');
    const hasSAV = rapports.some(r => r.is_sav);
    const hasTermine = rapports.every(r => TERMINES_STATUTS.includes(r.statut) || r.statut === 'archivé');
    const globalStatut = hasArchive ? 'archivé' : hasSAV ? 'sav' : hasTermine ? 'terminé' : 'encours';
    return { rapports, first, globalStatut, hasSAV };
  });

  const dossiersEncoursTous  = dossierItems.filter(d => d.globalStatut === 'encours' || d.globalStatut === 'sav');
  const dossiersTerminesTous = dossierItems.filter(d => d.globalStatut === 'terminé');
  const dossiersArchives = dossierItems.filter(d => d.globalStatut === 'archivé');

  // Les dossiers impayés sont regroupés à part (peu importe qu'ils soient en cours ou terminés),
  // pour ne pas les afficher deux fois et gagner de la place dans les sections normales.
  const estImpaye = d => d.rapports.some(r => estEnRetardPaiement(r));
  const dossiersImpayes  = dossierItems.filter(d => d.globalStatut !== 'archivé' && estImpaye(d));
  const dossiersEncours  = dossiersEncoursTous.filter(d => !estImpaye(d));
  const dossiersTermines = dossiersTerminesTous.filter(d => !estImpaye(d));

  dossiersEncours.sort((a,b) => (b.first.date||'').localeCompare(a.first.date||''));
  dossiersTermines.sort((a,b) => (b.first.date||'').localeCompare(a.first.date||''));
  dossiersImpayes.sort((a,b) => (b.first.date||'').localeCompare(a.first.date||''));
  dossiersArchives.sort((a,b) => (b.first.date_archivage||b.first.date||'').localeCompare(a.first.date_archivage||a.first.date||''));

  if(drafts.length > 0){
    container.appendChild(renderSectionTitle('Brouillons (' + drafts.length + ')', '#f5a623'));
    drafts.forEach(r => container.appendChild(buildDossierItem([r])));
  }
  if(dossiersImpayes.length > 0){
    const impayesTitle = renderSectionTitle(`Impayés (${dossiersImpayes.length})`, '#e0584f', 'impayes-container');
    container.appendChild(impayesTitle);
    const impayesContainer = document.createElement('div');
    impayesContainer.id = 'impayes-container';
    impayesContainer.style.display = 'none';
    container.appendChild(impayesContainer);
    dossiersImpayes.forEach(d => impayesContainer.appendChild(buildDossierItem(d.rapports)));
    if(window._ouvrirImpayes){
      window._ouvrirImpayes = false;
      impayesContainer.style.display = 'block';
      const lbl = impayesTitle.querySelector('span:last-child'); if(lbl) lbl.textContent = 'Masquer ▴';
      setTimeout(() => { try{ impayesTitle.scrollIntoView({behavior:'smooth', block:'start'}); }catch(e){} }, 80);
    }
  }
  if(dossiersEncours.length > 0){
    container.appendChild(renderSectionTitle('En cours (' + dossiersEncours.length + ')', '#1a73c8'));
    dossiersEncours.forEach(d => container.appendChild(buildDossierItem(d.rapports)));
  }
  if(dossiersTermines.length > 0){
    container.appendChild(renderSectionTitle('Terminés (' + dossiersTermines.length + ')', '#3fbf6f'));
    dossiersTermines.forEach(d => container.appendChild(buildDossierItem(d.rapports)));
  }
  if(dossiersArchives.length > 0){
    const archiveTitle = renderSectionTitle(`Archivés (${dossiersArchives.length})`, '#888', 'archive-container');
    container.appendChild(archiveTitle);
    const archiveContainer = document.createElement('div');
    archiveContainer.id = 'archive-container';
    archiveContainer.style.display = 'none';
    container.appendChild(archiveContainer);
    renderArchivesPage(dossiersArchives, archiveContainer, ARCHIVES_PAGE_SIZE);
  }
}

const ARCHIVES_PAGE_SIZE = 30;

function renderArchivesPage(dossiersArchives, archiveContainer, nbAffiches){
  archiveContainer.innerHTML = '';
  const aAfficher = dossiersArchives.slice(0, nbAffiches);
  aAfficher.forEach(d => archiveContainer.appendChild(buildDossierItem(d.rapports)));

  if(dossiersArchives.length > nbAffiches){
    const loadMoreBtn = document.createElement('button');
    loadMoreBtn.className = 'btn btn-outline';
    loadMoreBtn.style.cssText = 'width:100%;margin-top:0.6rem;font-size:0.85rem;';
    loadMoreBtn.textContent = `Charger plus (${aAfficher.length}/${dossiersArchives.length})`;
    loadMoreBtn.addEventListener('click', () => {
      renderArchivesPage(dossiersArchives, archiveContainer, nbAffiches + ARCHIVES_PAGE_SIZE);
    });
    archiveContainer.appendChild(loadMoreBtn);
  }
}

// Version synchrone de hasScheduledPosePieceRdv, pour l'utiliser dans le rendu de liste (pas d'await possible là-bas)
// Un RDV pose pièce est « programmé » pour ce dossier s'il est lié explicitement au CR ([[cr:id]]),
// ou à défaut (anciens RDV sans lien) s'il est encore à venir/non effectué, du même client et appareil,
// et pas antérieur au CR : un ancien RDV déjà effectué ne doit pas s'accrocher à un nouveau CR.
function rdvPosePieceCorrespond(rdv, r){
  if(rdv.type_rdv !== 'pose_piece' || rdv.statut === 'annule') return false;
  const crLinkMatch = (rdv.note_technicien || '').match(/\[\[cr:([^\]]+)\]\]/);
  if(crLinkMatch) return crLinkMatch[1] === r.id;
  if(rdv.statut === 'effectue' || rdv.statut === 'absent') return false;
  if(r.date && rdv.date && rdv.date < r.date) return false;
  const memeClient = (r.client_id && rdv.client_id === r.client_id) || (r.tel && rdv.tel === r.tel);
  const memeAppareil = (rdv.appareil || '') === (r.appareil || '');
  return memeClient && memeAppareil;
}
function getScheduledPosePieceRdv(r){
  return agendaRdvs.find(rdv => rdvPosePieceCorrespond(rdv, r)) || null;
}

const PIECE_SUIVI_LABELS = {
  en_attente: { label: 'En attente', color: '#888' },
  en_commande: { label: 'En commande', color: '#f5a623' },
  en_livraison: { label: 'En livraison', color: '#1a73c8' },
  recu: { label: 'Pièce reçue', color: '#3fbf6f' },
  posee: { label: 'Pièce posée', color: '#3fbf6f' },
  annulee: { label: 'Annulée (devis refusé/expiré)', color: '#8a97a8' }
};

// Exclut toutes les pièces commandées du montant facturé (devis refusé par le client,
// ou expiré sans réponse) : conserve ce qui a déjà été encaissé, recalcule le total
// et le reste à encaisser sans la/les pièce(s). Mutateur pur, n'enregistre pas en DB.
function exclurePiecesCommandeesDuDevis(r, motif, opts){
  const retirerDeplacement = !!(opts && opts.retirerDeplacement);
  r.piecesCommandees = (r.piecesCommandees || []).map(p => ({ ...p, statutClient: 'refusee', motifRefus: p.motifRefus || motif }));
  r['piece-desc'] = r.piecesCommandees.map(p => {
    const base = (p.nom || '') + (p.ref ? ` (Réf. ${p.ref})` : '');
    return base ? base + ' [refusée par le client]' : '';
  }).filter(Boolean).join(', ');

  r['prix-fournisseur'] = '';
  r['piece-cout'] = '';
  r['cout-pieces'] = '';
  // Devis refusé : le déplacement n'est plus facturé non plus (retiré du dossier et donc de la facture)
  if(retirerDeplacement){ r['cout-deplacement'] = ''; r.prestations = []; }
  const mo = (parseFloat(r['cout-mo']) || 0) + totalPrestations(r);
  const depl = parseFloat(r['cout-deplacement']) || 0;
  r['cout-total'] = (mo + depl).toFixed(2);
  const dejaVerse = r['paiement-statut'] === 'Acompte' ? (parseFloat(r['acompte-montant']) || 0) : 0;
  r['reste-encaisser'] = Math.max(0, (mo + depl) - dejaVerse).toFixed(2);
  if(r['commande-piece']) r['piece-suivi-statut'] = 'annulee';
  return r;
}

function buildDossierItem(rapports){
  const first = rapports[0];
  const item = document.createElement('div');
  item.className = 'list-item';
  item.style.cursor = 'pointer';

  const dateFmt = first.date ? new Date(first.date).toLocaleDateString('fr-FR') : '';
  const nbAppareils = rapports.length;
  const hasSAV = rapports.some(r => r.is_sav);

  // Statut global
  const TERMINES = ['Terminée','Non_reparable'];
  let statutBadge = '';
  if(first._isDraft){
    statutBadge = '<span class="badge" style="background:rgba(245,166,35,0.18);color:#f5a623;border:1px solid #f5a623;">Brouillon</span>';
  } else if(rapports.every(r => r.statut === 'archivé')){
    statutBadge = '<span class="badge" style="background:rgba(100,100,100,0.15);color:#888;border:1px solid #888;">Archivé</span>';
    if(first.date_archivage){
      statutBadge += `<span style="font-size:0.72rem;color:var(--text-muted);margin-left:4px;">le ${new Date(first.date_archivage).toLocaleDateString('fr-FR')}</span>`;
    }
  } else if(rapports.some(r => r.statut === 'Attente_piece')){
    statutBadge = '<span class="badge orange">En attente</span>';
  } else if(rapports.some(r => r.statut === 'En_devis')){
    statutBadge = '<span class="badge" style="background:rgba(79,140,255,0.15);color:#4f8cff;border:1px solid #4f8cff;">En devis</span>';
  } else if(rapports.every(r => TERMINES.includes(r.statut) || r.statut === 'archivé')){
    statutBadge = '<span class="badge green">Terminé</span>';
  } else if(rapports.some(r => r.statut === 'Non_reparable')){
    statutBadge = '<span class="badge red">Irréparable</span>';
  } else {
    statutBadge = '<span class="badge orange">En cours</span>';
  }
  if(hasSAV) statutBadge += '<span class="badge red" style="font-size:0.7rem;margin-left:4px;">SAV</span>';
  if(rapports.some(r => estEnRetardPaiement(r))) statutBadge += '<span class="badge" style="background:rgba(224,88,79,0.2);color:#e0584f;border:1px solid #e0584f;font-size:0.7rem;margin-left:4px;">Impayé</span>';
  if(rapports.some(r => devisAFaire(r))) statutBadge += '<span class="badge" style="background:rgba(245,166,35,0.18);color:#f5a623;border:1px solid #f5a623;font-size:0.7rem;margin-left:4px;">Devis à faire</span>';
  if(rapports.some(r => r['dossier-assurance'])) statutBadge += '<span class="badge" style="background:rgba(26,115,200,0.15);color:#1a73c8;border:1px solid #1a73c8;font-size:0.7rem;margin-left:4px;">Assurance</span>';

  // RDV de pose-pièce déjà programmé
  const rdvPosePiece = rapports.some(r => r.statut === 'Attente_piece') ? getScheduledPosePieceRdv(first) : null;
  if(rdvPosePiece){
    const dateRdv = rdvPosePiece.date ? new Date(rdvPosePiece.date + 'T00:00:00').toLocaleDateString('fr-FR', {day:'numeric', month:'short'}) : '';
    statutBadge += `<span class="badge" style="background:rgba(26,115,200,0.18);color:#1a73c8;border:1px solid #1a73c8;font-size:0.7rem;margin-left:4px;">Pose pièce le ${dateRdv}</span>`;
  }

  // Statut de suivi de la pièce commandée
  const pieceSuivi = rapports.find(r => r['commande-piece'] && r['piece-suivi-statut']);
  if(pieceSuivi){
    const info = PIECE_SUIVI_LABELS[pieceSuivi['piece-suivi-statut']];
    if(info) statutBadge += `<span class="badge" style="background:${info.color}22;color:${info.color};border:1px solid ${info.color};font-size:0.7rem;margin-left:4px;">${info.label}</span>`;
  }

  // Badges appareils
  const appareilBadges = rapports.map(r =>
    `<span style="font-size:0.72rem;background:rgba(255,255,255,0.06);border:1px solid var(--border);border-radius:4px;padding:0.1rem 0.4rem;">${escapeHtml(r.appareil||'Appareil')}</span>`
  ).join('');

  // Total global
  const totalGlobal = rapports.reduce((s,r) => s + (parseFloat(r['cout-total'])||0), 0);
  const totalFmt = totalGlobal > 0 ? totalGlobal.toFixed(2) + ' €' : '—';

  // Facture
  const allFacturees = rapports.every(r => r['facture-creee']);
  const someFacturees = rapports.some(r => r['facture-creee']);
  const factureBadge = allFacturees
    ? '<span class="badge green" style="font-size:0.7rem;">Facturé</span>'
    : someFacturees
      ? '<span class="badge orange" style="font-size:0.7rem;">Partiel</span>'
      : '<span class="badge" style="font-size:0.7rem;background:rgba(224,88,79,0.12);color:#e0584f;border:1px solid rgba(224,88,79,0.3);">Non facturé</span>';

  // Reste à payer (somme sur tous les rapports du dossier)
  const totalReste = rapports.reduce((s,r) => s + (parseFloat(r['reste-encaisser'])||0), 0);
  const resteBadge = totalReste > 0
    ? `<span class="badge red" style="font-size:0.7rem;">Reste ${totalReste.toFixed(2)} €</span>`
    : '';

  // Devis lié (le plus récent des devis liés à un des appareils de ce dossier)
  const devisLies = rapports.map(r => devisLight.find(d => d.rapport_app_id === r.id)).filter(Boolean);
  const devisRecent = devisLies.sort((a,b) => (b.sequence||0) - (a.sequence||0))[0];
  const devisBadge = devisRecent ? (
    devisRecent.statut_client === 'accepte' ? '<span class="badge" style="font-size:0.7rem;background:rgba(63,191,111,0.12);color:var(--green,#3fbf6f);border:1px solid var(--green,#3fbf6f);">Devis accepté</span>'
    : devisRecent.statut_client === 'refuse' ? '<span class="badge" style="font-size:0.7rem;background:rgba(224,82,82,0.12);color:#e05252;border:1px solid #e05252;">Devis refusé</span>'
    : devisRecent.statut_client === 'expire' ? '<span class="badge" style="font-size:0.7rem;background:rgba(138,151,168,0.15);color:#8a97a8;border:1px solid #8a97a8;">Devis expiré</span>'
    : devisRecent.statut === 'envoye' ? '<span class="badge" style="font-size:0.7rem;background:rgba(26,115,200,0.12);color:#1a73c8;border:1px solid #1a73c8;">Devis envoyé</span>'
    : '<span class="badge" style="font-size:0.7rem;background:rgba(255,255,255,0.06);color:var(--text-muted);border:1px solid var(--border);">Devis généré</span>'
  ) : '';

  item.innerHTML = `
    <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:0.5rem;width:100%;">
      <div style="flex:1;min-width:0;">
        <div class="name">${escapeHtml(first.prenom||'')} ${escapeHtml(first.nom||'')}</div>
        <div class="meta">${dateFmt}${first.ville ? ' · '+escapeHtml(first.ville) : ''}</div>
        ${nbAppareils > 1 ? `<div style="font-size:0.8rem;color:var(--blue);margin-top:0.1rem;">${nbAppareils} appareils</div>` : ''}
        <div style="display:flex;gap:0.3rem;flex-wrap:wrap;margin-top:0.3rem;">${appareilBadges}</div>
        <div style="display:flex;gap:0.3rem;flex-wrap:wrap;margin-top:0.3rem;">${statutBadge}</div>
      </div>
      <div style="text-align:right;flex-shrink:0;">
        <div style="font-weight:700;color:var(--orange);font-size:1rem;">${totalFmt}</div>
        <div style="margin-top:0.3rem;">${factureBadge}</div>
        ${resteBadge ? '<div style="margin-top:0.25rem;">'+resteBadge+'</div>' : ''}
        ${devisBadge ? '<div style="margin-top:0.25rem;">'+devisBadge+'</div>' : ''}
      </div>
    </div>
  `;

  item.addEventListener('click', () => {
    if(rapports.length === 1){
      showDetail(rapports[0]);
    } else {
      showDossier(rapports);
    }
  });
  return item;
}

document.getElementById('search-input').addEventListener('input', renderList);

// ---------- Suppression de tous les comptes-rendus ----------
// delete-all handler supprimé

// ---------- Vue détail (rapport complet) ----------
let currentDetailReport = null;

function dRow(label, value, leftAlign){
  if(value === undefined || value === null || value === '') value = '—';
  return `<div class="detail-row"><span class="dlabel">${escapeHtml(label)}</span><span class="dvalue${leftAlign ? ' left' : ''}">${value}</span></div>`;
}

// Ouvre l'appli SMS sur mobile ; sur ordinateur (aucun gestionnaire sms:), copie le message
// dans le presse-papier pour pouvoir le coller où on veut.
function ouvrirSms(tel, message){
  const estMobile = /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Macintosh/.test(navigator.userAgent));
  if(estMobile){
    window.location.href = 'sms:' + tel + '?body=' + encodeURIComponent(message);
    return;
  }
  const fin = (ok) => showToast(ok ? 'SMS indisponible sur ordinateur — message copié, colle-le dans ton application de messagerie' : 'SMS indisponible sur ordinateur', !ok);
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(message).then(() => fin(true)).catch(() => fin(false));
  } else fin(false);
}

// Petit bouton pour copier une référence de pièce en un clic (presse-papier)
function refCopyBtn(ref){
  const clean = (ref || '').toString().trim();
  if(!clean) return '';
  return ` <button class="copy-ref-btn" data-ref="${escapeHtml(clean)}" title="Copier la référence" style="background:none;border:none;cursor:pointer;color:var(--text-muted);font-size:0.95rem;padding:0 0.15rem;vertical-align:middle;">Copier</button>`;
}
document.addEventListener('click', (e) => {
  const btn = e.target.closest('.copy-ref-btn');
  if(!btn) return;
  const ref = btn.dataset.ref || '';
  if(!ref) return;
  const fallbackCopy = () => {
    const ta = document.createElement('textarea');
    ta.value = ref;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try{ document.execCommand('copy'); showToast('Référence copiée'); }
    catch(e){ showToast('Impossible de copier', true); }
    document.body.removeChild(ta);
  };
  if(navigator.clipboard && navigator.clipboard.writeText){
    navigator.clipboard.writeText(ref).then(() => showToast('Référence copiée')).catch(fallbackCopy);
  } else {
    fallbackCopy();
  }
});

function renderDetailContent(r, container){
  const c = container || document.getElementById('detail-content');
  const dateFmt = r.date ? new Date(r.date).toLocaleDateString('fr-FR') : '—';

  const statutColors = { 'Terminée': '#4ade80', 'Attente_piece': '#f5a623', 'En_devis': '#4f8cff', 'Non_reparable': '#e05252', 'archivé': '#778899' };
  const statutColor = statutColors[r.statut] || '#778899';
  const statutLabel = STATUT_LABELS[r.statut] || r.statut || '';

  // Dans la vue dossier (onglets), le nom du client est déjà affiché au-dessus des onglets :
  // on n'affiche ici que la référence, la date et le statut pour éviter la répétition.
  const headerHtml = `
    ${container ? '' : `<div class="detail-title">${escapeHtml(r.prenom||'')} ${escapeHtml(r.nom||'')}</div>`}
    <div class="detail-sub">${escapeHtml(r.ref||'')} · ${dateFmt}${r.heure ? ' à ' + escapeHtml(r.heure) : ''}</div>
    ${statutLabel ? `<div style="display:inline-flex;align-items:center;gap:0.3rem;background:${statutColor}22;color:${statutColor};font-size:0.72rem;font-weight:700;padding:0.25rem 0.7rem;border-radius:20px;margin-top:0.5rem;margin-bottom:1rem;">${escapeHtml(statutLabel)}</div>` : ''}
  `;

  if(!container){
    const headerEl = document.getElementById('detail-header');
    if(headerEl) headerEl.innerHTML = headerHtml;
  }

  let html = '';
  if(container){
    html += headerHtml;
  }

  // ---------- Fiche SAV (côté intervention de suivi) ----------
  if(r.is_sav && r.parent_app_id){
    const parent = reports.find(x => (x.app_id||x.id) === r.parent_app_id);
    const parentDateFmt = parent && parent.date ? new Date(parent.date).toLocaleDateString('fr-FR') : '';
    const sp = r.sav_piece || null;
    html += `<div style="background:rgba(224,88,79,0.08);border:1px solid #e0584f;border-radius:10px;padding:1rem;margin:0.8rem 0;">
      <h3 style="margin:0 0 0.5rem;color:#e0584f;">Fiche SAV${r.sav_raison ? ' — ' + escapeHtml(r.sav_raison) : ''}</h3>
      <div style="font-size:0.8rem;color:var(--text-muted);margin-bottom:0.8rem;">
        ${parent ? `Suite de l'intervention du ${parentDateFmt}` : 'Intervention d\'origine introuvable'}
        ${parent ? `<button class="btn btn-outline voir-dossier-origine-btn" data-parent-id="${escapeHtml(r.parent_app_id)}" style="margin-left:0.6rem;padding:0.2rem 0.6rem;font-size:0.78rem;">Voir le dossier d'origine</button>` : ''}
      </div>

      <div style="margin-bottom:0.8rem;">
        <div style="font-size:0.72rem;text-transform:uppercase;letter-spacing:0.03em;color:var(--text-muted);margin-bottom:0.25rem;">Problème signalé par le client</div>
        <div style="white-space:pre-wrap;font-size:0.9rem;">${r.sav_probleme ? escapeHtml(r.sav_probleme) : '—'}</div>
      </div>

      <div class="field" style="margin-bottom:0.8rem;">
        <label>Résolution apportée</label>
        <textarea id="sav-resolution-text" rows="3" placeholder="Ce qui a été fait pour résoudre le problème…" style="width:100%;box-sizing:border-box;">${escapeHtml(r.sav_resolution||'')}</textarea>
      </div>

      <div style="margin-bottom:0.8rem;">
        <label style="display:flex;align-items:center;gap:0.5rem;font-size:0.85rem;margin-bottom:0.6rem;cursor:pointer;">
          <input type="checkbox" id="sav-piece-toggle" ${sp ? 'checked' : ''}> Pièce remplacée sous SAV
        </label>
        <div id="sav-piece-fields" style="display:${sp ? 'flex' : 'none'};flex-direction:column;gap:0.5rem;">
          <input id="sav-piece-nom" placeholder="Nom de la pièce" value="${escapeHtml(sp?.nom||'')}" style="width:100%;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);box-sizing:border-box;">
          <input id="sav-piece-ref" placeholder="Référence" value="${escapeHtml(sp?.ref||'')}" style="width:100%;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);box-sizing:border-box;">
          <select id="sav-piece-facturee" style="width:100%;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);box-sizing:border-box;">
            <option value="non" ${!sp?.facturee ? 'selected' : ''}>Sous garantie (gratuit)</option>
            <option value="oui" ${sp?.facturee ? 'selected' : ''}>Facturée</option>
          </select>
          <input id="sav-piece-cout" type="number" step="0.01" placeholder="Coût facturé (€)" value="${sp?.cout||''}" style="display:${sp?.facturee ? 'block' : 'none'};width:100%;padding:0.5rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);box-sizing:border-box;">
        </div>
      </div>

      <button class="btn btn-primary" id="sav-fiche-save-btn" style="width:100%;">Enregistrer la fiche SAV</button>
      <button class="btn btn-outline" id="sav-planifier-pose-btn" style="width:100%;margin-top:0.5rem;">Planifier la pose de la pièce (nouveau RDV)</button>
    </div>`;
  }

  // ---------- Interventions SAV liées (côté dossier d'origine) ----------
  const savEnfants = reports.filter(x => x.parent_app_id === (r.app_id || r.id)).sort((a,b) => String(a.date||'').localeCompare(String(b.date||'')));
  if(savEnfants.length){
    html += `<div style="background:rgba(224,88,79,0.06);border:1px solid rgba(224,88,79,0.4);border-radius:10px;padding:0.8rem 1rem;margin:0.8rem 0;font-size:0.85rem;">
      <strong style="color:#e0584f;">${savEnfants.length} intervention${savEnfants.length>1?'s':''} SAV liée${savEnfants.length>1?'s':''}</strong>`;
    savEnfants.forEach(enfant => {
      const enfantDateFmt = enfant.date ? new Date(enfant.date).toLocaleDateString('fr-FR') : '';
      const enfantPieceLabel = enfant.sav_piece ? ` · ${escapeHtml(enfant.sav_piece.nom||'pièce')}${enfant.sav_piece.facturee ? ' (facturée)' : ' (garantie)'}` : '';
      html += `<div style="margin-top:0.5rem;padding-top:0.5rem;border-top:1px solid rgba(224,88,79,0.25);">
        <button class="btn btn-outline voir-sav-enfant-btn" data-enfant-id="${escapeHtml(enfant.app_id||enfant.id)}" style="padding:0.2rem 0.6rem;font-size:0.78rem;margin-bottom:0.35rem;">${enfantDateFmt} — ${escapeHtml(enfant.sav_raison||'SAV')}${enfant.statut && STATUT_LABELS[enfant.statut] ? ' · ' + escapeHtml(STATUT_LABELS[enfant.statut]) : ''}</button>
        ${enfant.sav_probleme ? `<div style="font-size:0.8rem;margin-top:0.2rem;"><span style="color:var(--text-muted);">Problème :</span> ${escapeHtml(enfant.sav_probleme)}</div>` : ''}
        ${enfant.sav_resolution ? `<div style="font-size:0.8rem;margin-top:0.15rem;"><span style="color:var(--text-muted);">Résolution :</span> ${escapeHtml(enfant.sav_resolution)}</div>` : ''}
        ${enfantPieceLabel ? `<div style="font-size:0.8rem;margin-top:0.15rem;">${enfantPieceLabel}</div>` : ''}
      </div>`;
    });
    html += `</div>`;
  }

  // ---------- Alerte impayé (> 15 jours, reste à encaisser) ----------
  if(estEnRetardPaiement(r)){
    const joursEcoules = joursDepuisIntervention(r);
    const reste = parseFloat(r['reste-encaisser']) || 0;
    html += `<div style="background:rgba(224,88,79,0.1);border:1px solid #e0584f;border-radius:10px;padding:1rem;margin-bottom:1rem;">
      <div style="font-weight:700;color:#e0584f;margin-bottom:0.4rem;">Impayé depuis ${joursEcoules} jours</div>
      <div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:0.8rem;">Reste à encaisser : ${reste.toFixed(2)} € — intervention du ${dateFrLong ? dateFrLong(r.date) : r.date}</div>
      <button class="btn btn-danger" id="relance-impaye-btn" style="width:100%;">Envoyer la relance (48h pour régulariser)</button>
    </div>`;
  }

  // ---------- Suivi rapide (éditable) ----------
  html += '<div class="detail-section"><h3>Suivi du dossier</h3>';
  html += '<div class="grid">';

  html += '<div class="field"><label>Statut de l\'intervention</label><select id="quick-statut">';
  Object.keys(STATUT_LABELS).forEach(key => {
    html += `<option value="${key}" ${r.statut === key ? 'selected' : ''}>${escapeHtml(STATUT_LABELS[key])}</option>`;
  });
  html += '</select></div>';

  html += '<div class="field"><label>Statut de paiement</label><select id="quick-paiement">';
  Object.keys(PAIEMENT_LABELS).forEach(key => {
    html += `<option value="${key}" ${r['paiement-statut'] === key ? 'selected' : ''}>${escapeHtml(PAIEMENT_LABELS[key])}</option>`;
  });
  html += '</select></div>';

  html += '</div>';

  if(r['commande-piece']){
    const suiviActuel = r['piece-suivi-statut'] || 'en_commande';
    html += '<div class="field" style="margin-top:0.6rem;"><label>Suivi de la pièce commandée</label>';
    html += '<select id="quick-piece-suivi">';
    Object.keys(PIECE_SUIVI_LABELS).forEach(key => {
      html += `<option value="${key}" ${suiviActuel === key ? 'selected' : ''}>${escapeHtml(PIECE_SUIVI_LABELS[key].label)}</option>`;
    });
    html += '</select></div>';
    const nbPiecesStock = piecesCommandeesPourAffichage(r).filter(p => p.statutClient !== 'refusee').length;
    if(nbPiecesStock && suiviActuel !== 'posee' && suiviActuel !== 'annulee'){
      html += `<button type="button" class="btn btn-outline" id="quick-piece-recue-stock-btn" style="margin-top:0.5rem;width:100%;">Pièce(s) reçue(s) — ajouter ${nbPiecesStock > 1 ? 'les ' + nbPiecesStock + ' pièces' : 'la pièce'} au stock</button>`;
    }
  }
  else {
    // Pièces du devis présentes même sans case « commande de pièce » cochée : bouton disponible aussi
    const nbPiecesStock2 = piecesCommandeesPourAffichage(r).filter(p => p.statutClient !== 'refusee').length;
    if(nbPiecesStock2 && r['piece-suivi-statut'] !== 'posee'){
      html += `<button type="button" class="btn btn-outline" id="quick-piece-recue-stock-btn" style="margin-top:0.6rem;width:100%;">Pièce(s) reçue(s) — ajouter ${nbPiecesStock2 > 1 ? 'les ' + nbPiecesStock2 + ' pièces' : 'la pièce'} au stock</button>`;
    }
  }

  // Pièces uniquement présentes dans le devis (CR sans pièces saisies) : bouton pour les passer au stock
  const devisPourStock = devisLight.find(d => d.rapport_app_id === r.id && d.statut_client !== 'refuse' && d.statut_client !== 'expire');
  if(devisPourStock && !piecesCommandeesPourAffichage(r).filter(p => p.statutClient !== 'refusee').length
     && r['piece-suivi-statut'] !== 'posee'){
    html += `<button type="button" class="btn btn-outline" id="quick-piece-devis-stock-btn" data-devis="${escapeHtml(devisPourStock.app_id)}" style="margin-top:0.6rem;width:100%;">Pièce(s) reçue(s) — ajouter les pièces du devis ${escapeHtml(devisPourStock.numero || '')} au stock</button>`;
  }

  html += '<div class="checkbox-row" style="margin-top:0.8rem;">';
  html += `<input type="checkbox" id="quick-exclu-impaye" ${r['exclu-impaye'] ? 'checked' : ''}>`;
  html += '<label for="quick-exclu-impaye">Ne pas compter comme impayé <span style="font-weight:400;color:var(--text-muted);">(ex : en attente d\'une pièce, reste à encaisser normal)</span></label>';
  html += '</div>';

  html += '<div class="checkbox-row" style="margin-top:0.4rem;">';
  html += `<input type="checkbox" id="quick-devis-a-faire" ${r['devis-a-faire'] ? 'checked' : ''}>`;
  html += '<label for="quick-devis-a-faire">Devis à faire <span style="font-weight:400;color:var(--text-muted);">(pense-bête, se décoche une fois le devis généré)</span></label>';
  html += '</div>';

  html += '<div class="checkbox-row" style="margin-top:0.4rem;">';
  html += `<input type="checkbox" id="quick-dossier-assurance" ${r['dossier-assurance'] ? 'checked' : ''}>`;
  html += '<label for="quick-dossier-assurance">Dossier assurance <span style="font-weight:400;color:var(--text-muted);">(exclu automatiquement de l\'impayé à 15 jours)</span></label>';
  html += '</div>';

  html += '<div class="field" style="margin-top:0.6rem;"><label>Téléphone interlocuteur <span style="font-weight:400;color:var(--text-muted);">(si différent — personne qui recevra le technicien)</span></label>';
  html += `<input type="tel" id="quick-tel-interlocuteur" placeholder="Facultatif" value="${escapeHtml(r['tel-interlocuteur']||'')}"></div>`;

  const typeClientActuel = r['type-client'] || 'particulier';
  html += '<div class="field" style="margin-top:0.6rem;"><label>Type de client</label>';
  html += `<select id="quick-type-client">
    <option value="particulier" ${typeClientActuel === 'particulier' ? 'selected' : ''}>Particulier</option>
    <option value="professionnel" ${typeClientActuel === 'professionnel' ? 'selected' : ''}>Professionnel</option>
  </select></div>`;
  html += `<div id="quick-entreprise-fields" style="display:${typeClientActuel === 'professionnel' ? 'block' : 'none'};">
    <div class="field" style="margin-top:0.5rem;"><label>Nom de l'entreprise</label><input type="text" id="quick-entreprise-nom" placeholder="Raison sociale" value="${escapeHtml(r['entreprise-nom']||'')}"></div>
    <div class="field" style="margin-top:0.5rem;"><label>N° SIRET</label><input type="text" id="quick-entreprise-siret" placeholder="14 chiffres" maxlength="14" value="${escapeHtml(r['entreprise-siret']||'')}"></div>
  </div>`;

  const remboursementActif = !!r['remboursement-montant'] && parseFloat(r['remboursement-montant']) > 0;
  html += `<div class="checkbox-row" style="margin-top:0.6rem;">
    <input type="checkbox" id="quick-remboursement-toggle" ${remboursementActif ? 'checked' : ''}>
    <label for="quick-remboursement-toggle">Remboursement / geste commercial effectué</label>
  </div>`;
  html += `<div id="quick-remboursement-fields" style="display:${remboursementActif ? 'block' : 'none'};">
    <div class="field" style="margin-top:0.5rem;"><label>Motif</label><input type="text" id="quick-remboursement-motif" placeholder="Ex : appareil rendu défectueux, insatisfaction..." value="${escapeHtml(r['remboursement-motif']||'')}"></div>
    <div class="field" style="margin-top:0.5rem;"><label>Montant remboursé (€)</label><input type="number" id="quick-remboursement-montant" step="0.01" min="0" placeholder="0.00" value="${escapeHtml(r['remboursement-montant']||'')}"></div>
    <div class="field" style="margin-top:0.5rem;"><label>Sur quelle partie ?</label>
      <select id="quick-remboursement-categorie">
        <option value="piece" ${r['remboursement-categorie']==='piece'?'selected':''}>Pièce</option>
        <option value="mo" ${r['remboursement-categorie']==='mo'?'selected':''}>Main d'œuvre</option>
        <option value="deplacement" ${r['remboursement-categorie']==='deplacement'?'selected':''}>Déplacement</option>
      </select>
    </div>
  </div>`;

  html += '<div class="checkbox-row" style="margin-top:0.4rem;">';
  html += `<input type="checkbox" id="quick-facture" ${r['facture-creee'] ? 'checked' : ''}>`;
  html += '<label for="quick-facture">Facture créée / envoyée</label></div>';

  html += '<div class="actions" style="margin-top:0.8rem;">';
  html += '<button class="btn btn-primary" id="quick-update-btn">Mettre à jour le dossier</button>';
  html += '</div>';
  html += '</div>';

  html += '<div class="detail-section"><h3>Client</h3>';
  html += dRow('Adresse', escapeHtml(`${r.adresse||''}${r.adresse2 ? ', ' + r.adresse2 : ''}, ${r.cp||''} ${r.ville||''}`));
  // Boutons adresse
  const addrFull = `${r.adresse||''} ${r.cp||''} ${r.ville||''}`.trim();
  const addrCopie = `${r.adresse||''}${r.adresse2 ? ', ' + r.adresse2 : ''} ${r.cp||''} ${r.ville||''}`.trim();
  if(addrFull){
    html += '<div style="display:flex;gap:0.6rem;flex-wrap:wrap;margin-bottom:0.6rem;">';
    const logoWazeHtml = (_agendaConfigCache && _agendaConfigCache.logoWaze) ? `<img src="${_agendaConfigCache.logoWaze}" style="width:16px;height:16px;object-fit:contain;vertical-align:-3px;margin-right:0.3rem;">` : '';
    html += `<button class="btn btn-secondary" style="font-size:0.82rem;padding:0.35rem 0.8rem;" onclick="openWaze(decodeURIComponent('${encodeURIComponent(addrFull).replace(/'/g,'%27')}'))">${logoWazeHtml}Waze</button>`;
    html += `<button class="btn btn-outline" style="font-size:0.82rem;padding:0.35rem 0.8rem;" onclick="copyAddr(decodeURIComponent('${encodeURIComponent(addrCopie).replace(/'/g,'%27')}'))">Copier adresse</button>`;

    html += '</div>';
  }
  html += dRow('Téléphone', '<span id="cr-tel-cell">' + ((r.tel || r['tel-interlocuteur']) ? blocTelephones(r.tel, r['tel-interlocuteur']) : '—') + '</span>');
  // Complète avec les numéros de la fiche client et du rendez-vous d'origine (l'interlocuteur n'est pas toujours recopié sur le CR)
  setTimeout(async () => {
    const cell = document.getElementById('cr-tel-cell');
    if(!cell) return;
    try{ if(r.client_id && !allClients.length) await loadClients(); }catch(e){ console.error(e); }
    const cl = r.client_id ? allClients.find(x => x.app_id === r.client_id) : null;
    const rdv = r.rdv_app_id ? (agendaRdvs || []).find(x => x.app_id === r.rdv_app_id) : null;
    const f = fusionnerTelephones([r.tel, cl && cl.tel, rdv && rdv.tel], [r['tel-interlocuteur'], cl && cl.tel_interlocuteur, rdv && rdv.tel_interlocuteur]);
    if(f.principaux || f.inter){ const el = document.getElementById('cr-tel-cell'); if(el) el.innerHTML = blocTelephones(f.principaux, f.inter); }
  }, 0);
  html += `<div class="detail-row"><span class="dlabel">Email</span><span class="dvalue" id="detail-email-value">${escapeHtml(r.email)}</span></div>`;
  html += dRow('Technicien', escapeHtml(r.technicien));
  html += '</div>';

  html += '<div class="detail-section"><h3>Appareil</h3>';
  html += dRow('Type', escapeHtml(r.appareil));
  html += dRow('Marque / Modèle', escapeHtml(`${r.marque||''} ${r.modele||''}`.trim()));
  html += dRow('Numéro de série', escapeHtml(r.serie));
  html += dRow('Âge approximatif', formatAge(r.age));
  html += '</div>';

  if(r.plaquePhoto){
    html += '<div class="detail-section"><h3>Plaque signalétique</h3>';
    html += `<img src="${r.plaquePhoto}" alt="Plaque signalétique" class="zoomable-photo" style="max-width:240px; border-radius:8px; border:1px solid var(--border); cursor:pointer;">`;
    html += '</div>';
  }

  html += '<div class="detail-section"><h3>Diagnostic & intervention</h3>';
  html += dRow('Panne signalée', escapeHtml(r.panne), true);
  html += dRow('Diagnostic', escapeHtml(r.diagnostic), true);
  html += dRow('Travaux effectués', escapeHtml(r.travaux), true);
  if(r['evenement-exterieur']){
    const labelsEvenementDetail = { climatique: 'Climatique', electrique: 'Électrique', autre: 'Autre' };
    html += dRow('Événement extérieur', escapeHtml(labelsEvenementDetail[r['evenement-type']] || 'Oui') + (r['evenement-details'] ? ' — ' + escapeHtml(r['evenement-details']) : ''), true);
  }
  html += dRow('Statut', escapeHtml(STATUT_LABELS[r.statut] || r.statut || ''));
  html += dRow('Durée', formatDuree(r.duree));
  html += '</div>';

  // Normalise les pièces de stock (tableau ou ancien format objet unique)
  const stockPiecesArr = Array.isArray(r.stockPieces) ? r.stockPieces : (r.stockPiece ? [r.stockPiece] : []);

  if(r.garantie || r['commande-piece'] || stockPiecesArr.length){
    html += '<div class="detail-section"><h3>Pièces détachées</h3>';
    if(r.garantie){
      html += dRow('Garantie', 'Intervention sous garantie — client non facturé');
    } else if(stockPiecesArr.length){
      stockPiecesArr.forEach(p => {
        html += dRow('Pièce (stock)', escapeHtml(p.nom || '') + (p.ref ? ' — ' + escapeHtml(p.ref) + refCopyBtn(p.ref) : ''));
      });
    } else if(piecesCommandeesPourAffichage(r).length){
      piecesCommandeesPourAffichage(r).forEach(p => {
        const refClean = cleanRef(p.ref);
        const estRefusee = p.statutClient === 'refusee';
        const valeur = estRefusee
          ? `<span style="color:#e05252;">Refusée par le client${p.motifRefus ? ' — ' + escapeHtml(p.motifRefus) : ''}</span>`
          : [refClean ? `Réf. ${escapeHtml(refClean)}${refCopyBtn(refClean)}` : '', p.prixVente ? parseFloat(p.prixVente).toFixed(2) + ' €' : ''].filter(Boolean).join(' — ') || '—';
        html += dRow(cleanNom(p.nom) || 'Pièce', valeur);
      });
      if(r['piece-cout']) html += dRow('Total pièces + livraison (facturées)', parseFloat(r['piece-cout']).toFixed(2) + ' €');
    } else {
      html += dRow('Désignation', escapeHtml(r['piece-desc']), true);
      html += dRow('Prix facturé', r['piece-cout'] ? parseFloat(r['piece-cout']).toFixed(2) + ' €' : '—');
    }
    html += '</div>';
  }

  const piecesAffichees = (Array.isArray(r.piecesPosees) && r.piecesPosees.length)
    ? r.piecesPosees
    : (r.pieceDeposeNom ? [{ nom: r.pieceDeposeNom, ref: r.pieceDeposeRef }] : []);
  if(piecesAffichees.length){
    html += `<div class="detail-section"><h3>Pièce${piecesAffichees.length > 1 ? 's posées' : ' posée'}</h3>`;
    piecesAffichees.forEach((p, i) => {
      if(piecesAffichees.length > 1) html += `<p style="margin:0.3rem 0 0.1rem;font-weight:600;color:var(--text-muted);font-size:0.8rem;">Pièce ${i+1}</p>`;
      html += dRow('Nom', escapeHtml(p.nom || ''));
      html += dRow('Référence', p.ref ? escapeHtml(p.ref) + refCopyBtn(p.ref) : '');
    });
    if(Array.isArray(r.pieceDeposePhotos) && r.pieceDeposePhotos.length){
      html += '<div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.4rem;">';
      r.pieceDeposePhotos.forEach(src => {
        html += `<img src="${src}" class="zoomable-photo" style="width:80px;height:80px;object-fit:contain;background:rgba(0,0,0,0.35);border-radius:8px;border:1px solid var(--border);cursor:pointer;">`;
      });
      html += '</div>';
    }
    html += '</div>';
  }

  html += '<div class="detail-section"><h3>Facturation</h3>';

  html += '<div style="background:rgba(255,255,255,0.03);border-radius:10px;padding:0.6rem 0.9rem;margin-bottom:0.8rem;">';
  html += dRow('Main d\'œuvre', r['cout-mo'] ? parseFloat(r['cout-mo']).toFixed(2) + ' €' : '—');
  prestationsDe(r).forEach(p => { html += dRow('Prestation : ' + escapeHtml(p.libelle || ''), (parseFloat(p.prix) || 0).toFixed(2) + ' €'); });
  html += dRow('Pièces facturées', r['cout-pieces'] ? parseFloat(r['cout-pieces']).toFixed(2) + ' €' : '—');
  html += dRow('Déplacement', r['cout-deplacement'] ? parseFloat(r['cout-deplacement']).toFixed(2) + ' €' : '—');
  html += `<div class="detail-row" style="border-top:1px solid var(--border);border-bottom:none;padding-top:0.5rem;margin-top:0.2rem;"><span class="dlabel" style="font-weight:600;">Total</span><span class="dvalue" style="font-size:1.1rem;font-weight:700;">${r['cout-total'] ? parseFloat(r['cout-total']).toFixed(2) + ' €' : '—'}</span></div>`;
  html += '</div>';

  html += '<div style="background:rgba(255,255,255,0.03);border-radius:10px;padding:0.6rem 0.9rem;">';
  html += dRow('Statut paiement', escapeHtml(PAIEMENT_LABELS[r['paiement-statut']] || r['paiement-statut'] || ''));
  if(r['paiement-statut'] === 'Acompte'){
    html += dRow('Montant acompte', r['acompte-montant'] ? parseFloat(r['acompte-montant']).toFixed(2) + ' €' : '—');
  }
  html += dRow('Moyen de paiement', escapeHtml(r['paiement-moyen']));
  const reste = parseFloat(r['reste-encaisser']) || 0;
  html += `<div class="detail-row" style="border-bottom:none;"><span class="dlabel">Reste à encaisser</span><span class="dvalue" style="font-weight:700;color:${reste > 0 ? 'var(--orange)' : 'var(--green,#3fbf6f)'};">${reste.toFixed(2)} €</span></div>`;
  const devisLie = devisLight.find(d => d.rapport_app_id === r.id);
  if(devisLie){
    const infoDevis = devisLie.statut_client === 'accepte' ? { label: 'Devis accepté', couleur: 'var(--green,#3fbf6f)' }
      : devisLie.statut_client === 'refuse' ? { label: 'Devis refusé' + (devisLie.motif_refus ? ' — ' + escapeHtml(devisLie.motif_refus) : ''), couleur: '#e05252' }
      : devisLie.statut_client === 'expire' ? { label: 'Devis expiré (non répondu après 30 jours)', couleur: '#8a97a8' }
      : devisLie.statut === 'envoye' ? { label: 'Devis envoyé', couleur: '#1a73c8' }
      : { label: 'Devis généré', couleur: 'var(--text-muted)' };
    html += `<div class="detail-row" style="border-bottom:none;"><span class="dlabel">Devis</span><span class="dvalue" style="font-weight:600;color:${infoDevis.couleur};">${infoDevis.label}</span></div>`;
    const piecesNonRefusees = Array.isArray(r.piecesCommandees) ? r.piecesCommandees.filter(p => p.statutClient !== 'refusee') : [];
    if(!devisLie.statut_client || devisLie.statut_client === 'en_attente'){
      html += `<div style="margin-top:0.6rem;"><button class="btn btn-outline" id="cr-devis-refuse-btn" style="font-size:0.82rem;padding:0.4rem 0.8rem;color:#e05252;border-color:#e05252;">Classer le devis en refus</button></div>`;
    }
    if((devisLie.statut_client === 'refuse' || devisLie.statut_client === 'expire') && piecesNonRefusees.length){
      html += `<div style="margin-top:0.6rem;"><button class="btn btn-outline" id="exclure-pieces-devis-refuse-btn" style="font-size:0.82rem;padding:0.4rem 0.8rem;color:#e05252;border-color:#e05252;">Exclure pièce(s) + déplacement du CR (devis refusé/expiré)</button></div>`;
    }
  }
  if(['Terminée','Non_reparable','archivé'].includes(r.statut)){
    const comps = Array.isArray(r.complements) ? r.complements : [];
    html += '<div class="detail-section"><h3>Complément (pièce ajoutée après coup)</h3>';
    comps.forEach((cp, i) => {
      html += `<div class="detail-row"><span class="dlabel">${escapeHtml(cp.numero || 'Facture')} · ${escapeHtml(cp.nom || 'Complément')}</span><span class="dvalue">${(parseFloat(cp.total)||0).toFixed(2)} € <button class="btn btn-outline cr-complement-voir" data-i="${i}" style="font-size:0.75rem;padding:0.2rem 0.5rem;margin-left:0.4rem;">Voir</button> <button class="btn btn-outline cr-complement-dl" data-i="${i}" style="font-size:0.75rem;padding:0.2rem 0.5rem;">Télécharger</button> <button class="btn btn-outline cr-complement-mail" data-i="${i}" style="font-size:0.75rem;padding:0.2rem 0.5rem;">Envoyer</button></span></div>`;
    });
    html += '<button class="btn btn-outline" id="cr-complement-add-btn" style="font-size:0.85rem;padding:0.45rem 0.9rem;">Ajouter une pièce / facture complémentaire</button></div>';
  }
  html += `<div class="detail-row" style="border-bottom:none;"><span class="dlabel">Facture créée</span><span class="dvalue" style="font-weight:600;color:${r['facture-creee'] ? 'var(--green,#3fbf6f)' : 'var(--orange)'};">${r['facture-creee'] ? 'Oui' : 'Non'}</span></div>`;
  html += '</div>';

  html += '</div>';

  html += '<div class="detail-section"><h3>Notes</h3>';
  html += dRow('Remarques', escapeHtml(r.notes), true);
  html += dRow('Sous garantie', r.garantie ? 'Oui' : 'Non');
  html += dRow('Conseils d\'entretien souhaités', r['conseils-entretien'] ? 'Oui' : 'Non');
  html += '</div>';

  if(Array.isArray(r.photos) && r.photos.length){
    html += '<div class="detail-section"><h3>Photos de l\'intervention</h3>';
    html += '<div class="detail-photos">';
    r.photos.forEach((src, idx) => {
      html += `<div class="detail-photo-wrap"><img src="${src}" alt="Photo intervention"></div>`;
    });
    html += '</div>';
    html += '<p style="font-size:0.78rem;color:var(--text-muted);margin-top:0.4rem;">Appuyez sur une photo pour la supprimer</p>';
    html += '</div>';
  }

  if(r.signature){
    html += '<div class="detail-section detail-sig"><h3>Signature client</h3>';
    html += `<img src="${r.signature}" alt="Signature client">`;
    html += '</div>';
  } else if(!r._isDraft){
    html += '<div class="detail-section">';
    html += '<button class="btn btn-primary quick-sign-btn" style="width:100%;">Faire signer le CR</button>';
    html += '</div>';
  }

  c.innerHTML = html;

  c.querySelector('#cr-complement-add-btn')?.addEventListener('click', () => ouvrirComplementFacture(r));
  c.querySelectorAll('.cr-complement-voir').forEach(b => b.addEventListener('click', async () => {
    const cp = (r.complements || [])[parseInt(b.dataset.i, 10)];
    if(!cp) return;
    try{
      const { data, error } = await sb.from('factures').select('pdf_base64,numero').eq('app_id', cp.facture_app_id).single();
      if(error) throw error;
      const bin = atob(data.pdf_base64); const arr = new Uint8Array(bin.length);
      for(let k = 0; k < bin.length; k++) arr[k] = bin.charCodeAt(k);
      const url = URL.createObjectURL(new Blob([arr], { type: 'application/pdf' }));
      window.open(url, '_blank');
      setTimeout(() => URL.revokeObjectURL(url), 60000);
    }catch(e){ console.error(e); showToast('Facture introuvable', true); }
  }));
  c.querySelectorAll('.cr-complement-dl').forEach(b => b.addEventListener('click', async () => {
    const cp = (r.complements || [])[parseInt(b.dataset.i, 10)];
    if(!cp) return;
    try{
      const { data, error } = await sb.from('factures').select('pdf_base64,numero').eq('app_id', cp.facture_app_id).single();
      if(error) throw error;
      const a = document.createElement('a');
      a.href = 'data:application/pdf;base64,' + data.pdf_base64; a.download = `${data.numero}.pdf`;
      document.body.appendChild(a); a.click(); document.body.removeChild(a);
    }catch(e){ console.error(e); showToast('Facture introuvable', true); }
  }));
  c.querySelectorAll('.cr-complement-mail').forEach(b => b.addEventListener('click', async () => {
    const cp = (r.complements || [])[parseInt(b.dataset.i, 10)];
    if(!cp) return;
    try{ await envoyerFactureComplement(r, cp); }
    catch(e){ console.error(e); showToast('Échec de l\'envoi : ' + (e.message || 'voir console'), true); }
  }));
  c.querySelector('#cr-devis-refuse-btn')?.addEventListener('click', async () => {
    const dv = devisLight.find(d => d.rapport_app_id === r.id);
    if(!dv) return;
    const saisie = prompt(`Devis ${dv.numero || ''} refusé (par le client ou l'assurance).\nMotif (facultatif) :`, '');
    if(saisie === null) return;
    const motif = 'Refusé' + (saisie.trim() ? ' — ' + saisie.trim() : ' (saisi manuellement)');
    if(!confirm('Confirmer le refus ? Les pièces et le déplacement seront retirés du montant facturé et du coût réel (ce qui a déjà été encaissé est conservé).')) return;
    try{
      await classerDevisSansSuite(dv.app_id, dv.rapport_app_id, motif, 'refuse');
      showToast('Devis classé en refus');
      const maj = reports.find(x => x.id === r.id) || r;
      showDetail(maj);
    }catch(e){
      console.error('Erreur refus devis :', e);
      showToast('Échec de la mise à jour', true);
    }
  });

  c.querySelector('#exclure-pieces-devis-refuse-btn')?.addEventListener('click', async () => {
    if(!confirm('Devis refusé : marquer la/les pièce(s) commandée(s) comme refusées ET retirer le déplacement du montant facturé ? Les pièces resteront visibles dans le CR mais ne seront plus facturées — ce qui a déjà été encaissé est conservé.')) return;
    const devisLie = devisLight.find(d => d.rapport_app_id === r.id);
    const motif = (devisLie && devisLie.motif_refus) ? devisLie.motif_refus : 'Devis refusé par le client';

    exclurePiecesCommandeesDuDevis(r, motif, { retirerDeplacement: true });

    try{
      await saveReportToSupabase(r);
      showToast('Pièce(s) et déplacement exclus du montant facturé');
      showDetail(r);
    }catch(e){
      console.error('Erreur exclusion pièce devis refusé :', e);
      showToast('Échec de la mise à jour', true);
    }
  });

  c.querySelector('#quick-type-client')?.addEventListener('change', (e) => {
    c.querySelector('#quick-entreprise-fields').style.display = e.target.value === 'professionnel' ? 'block' : 'none';
  });

  c.querySelector('#quick-remboursement-toggle')?.addEventListener('change', (e) => {
    c.querySelector('#quick-remboursement-fields').style.display = e.target.checked ? 'block' : 'none';
  });

  c.querySelector('.quick-sign-btn')?.addEventListener('click', () => {
    window._quickSignReportId = r.id;
    document.getElementById('fullscreen-sig').click();
  });

  c.querySelector('.voir-dossier-origine-btn')?.addEventListener('click', (e) => {
    const parentId = e.currentTarget.dataset.parentId;
    const parent = reports.find(x => (x.app_id||x.id) === parentId);
    if(parent) showDetail(parent);
  });
  c.querySelectorAll('.voir-sav-enfant-btn').forEach(btn => {
    btn.addEventListener('click', (e) => {
      const enfantId = e.target.dataset.enfantId;
      const enfant = reports.find(x => (x.app_id||x.id) === enfantId);
      if(enfant) showDetail(enfant);
    });
  });

  // ---------- Fiche SAV : toggles et sauvegarde ----------
  const savPieceToggle = c.querySelector('#sav-piece-toggle');
  if(savPieceToggle){
    savPieceToggle.addEventListener('change', () => {
      c.querySelector('#sav-piece-fields').style.display = savPieceToggle.checked ? 'flex' : 'none';
    });
    c.querySelector('#sav-piece-facturee')?.addEventListener('change', (e) => {
      c.querySelector('#sav-piece-cout').style.display = e.target.value === 'oui' ? 'block' : 'none';
    });
  }

  c.querySelector('#relance-impaye-btn')?.addEventListener('click', () => envoyerRelanceImpaye(r));

  c.querySelector('#sav-planifier-pose-btn')?.addEventListener('click', () => {
    const origine = reports.find(x => (x.app_id||x.id) === r.parent_app_id) || r;
    const nomPiece = (r.sav_piece && r.sav_piece.nom) ? ' (' + r.sav_piece.nom + ')' : '';
    ouvrirRdvSav(origine, 'Pose de la pièce SAV' + nomPiece, 'Suite du contrôle SAV du ' + (r.date ? new Date(r.date).toLocaleDateString('fr-FR') : '') + (r.diagnostic ? ' — ' + r.diagnostic : ''));
  });

  const savFicheSaveBtn = c.querySelector('#sav-fiche-save-btn');
  if(savFicheSaveBtn){
    savFicheSaveBtn.addEventListener('click', async () => {
      const idx = reports.findIndex(rep => rep.id === r.id);
      if(idx === -1){ showToast('Compte-rendu introuvable', true); return; }
      const resolution = c.querySelector('#sav-resolution-text').value.trim();
      const pieceActive = c.querySelector('#sav-piece-toggle').checked;
      let sav_piece = null;
      if(pieceActive){
        const facturee = c.querySelector('#sav-piece-facturee').value === 'oui';
        sav_piece = {
          nom: c.querySelector('#sav-piece-nom').value.trim(),
          ref: c.querySelector('#sav-piece-ref').value.trim(),
          facturee: facturee,
          cout: facturee ? (c.querySelector('#sav-piece-cout').value || '') : ''
        };
      }
      reports[idx].sav_resolution = resolution;
      reports[idx].sav_piece = sav_piece;
      r.sav_resolution = resolution;
      r.sav_piece = sav_piece;
      await saveReportToSupabase(reports[idx]);
      showToast('Fiche SAV enregistrée');
    });
  }

  const recueDevisBtn = document.getElementById('quick-piece-devis-stock-btn');
  if(recueDevisBtn){
    recueDevisBtn.addEventListener('click', async () => {
      recueDevisBtn.disabled = true;
      const ok = await ajouterPiecesDevisAuStock(recueDevisBtn.dataset.devis);
      if(ok){
        const idx = reports.findIndex(rep => rep.id === r.id);
        if(idx !== -1){
          reports[idx]['piece-suivi-statut'] = 'recu';
          try{ await saveReportToSupabase(reports[idx]); }catch(e){ console.error(e); }
          renderDetailContent(reports[idx], container);
          return;
        }
      }
      recueDevisBtn.disabled = false;
    });
  }

  // Pièces du devis reçues du fournisseur : passage en stock « Pièces commandées » sans ressaisie
  const recueStockBtn = document.getElementById('quick-piece-recue-stock-btn');
  if(recueStockBtn){
    recueStockBtn.addEventListener('click', async () => {
      const idx = reports.findIndex(rep => rep.id === r.id);
      if(idx === -1) return;
      const rep = reports[idx];
      const pieces = piecesCommandeesPourAffichage(rep).filter(p => p.statutClient !== 'refusee' && p.nom && p.nom.trim() && !/^\s*(frais\s+de\s+)?(livraison|port|exp[ée]dition)/i.test(p.nom));
      if(!pieces.length){ showToast('Aucune pièce à ajouter', true); return; }
      // Livraison = part du coût pièces facturé en plus du prix des pièces : intégrée à la 1re pièce, jamais en ligne séparée
      const sommeVente = pieces.reduce((sum, p) => sum + (parseFloat(p.prixVente) || 0), 0);
      const livraisonCR = Math.max(0, (parseFloat(rep['cout-pieces']) || 0) - sommeVente);
      const prixStock = pieces.map((p, i) => {
        const pv = parseFloat(p.prixVente) || 0;
        return (i === 0 && pv > 0 && sommeVente > 0 && livraisonCR > 0.01 && livraisonCR < 50) ? pv + livraisonCR : pv;
      });
      if(rep['piece-suivi-statut'] === 'recu' && !confirm('Ces pièces sont déjà marquées comme reçues (et peut-être déjà au stock). Les ajouter encore une fois ?')) return;
      recueStockBtn.disabled = true;
      recueStockBtn.textContent = 'Ajout au stock…';
      try{
        const rows = pieces.map((p, i) => ({
          app_id: 'stk_' + Date.now() + '_' + i,
          nom: p.nom.trim(),
          ref: (p.ref || '').trim(),
          quantite: 1,
          prix_vente: prixStock[i] ? prixStock[i].toFixed(2) : '',
          garantie: '3 mois'
        }));
        const { error } = await sb.from('stock_pieces').insert(rows);
        if(error) throw error;
        rep['piece-suivi-statut'] = 'recu';
        rep['piece-recue'] = true;
        await saveReportToSupabase(rep);
        showToast(`${rows.length} pièce${rows.length > 1 ? 's' : ''} ajoutée${rows.length > 1 ? 's' : ''} au stock`);
        renderDetailContent(rep, container);
      }catch(e){
        console.error('Erreur ajout pièces reçues au stock :', e);
        showToast('Échec de l\'ajout au stock', true);
        recueStockBtn.disabled = false;
        recueStockBtn.textContent = 'Réessayer l\'ajout au stock';
      }
    });
  }

  const quickBtn = document.getElementById('quick-update-btn');
  if(quickBtn){
    quickBtn.addEventListener('click', async () => {
      const idx = reports.findIndex(rep => rep.id === r.id);
      if(idx === -1){
        showToast('Compte-rendu introuvable', true);
        return;
      }
      const statutEl = document.getElementById('quick-statut');
      const paiementEl = document.getElementById('quick-paiement');
      const factureEl = document.getElementById('quick-facture');
      const telInterlocuteurEl = document.getElementById('quick-tel-interlocuteur');
      const typeClientEl = document.getElementById('quick-type-client');
      const resteAvantModifQuick = parseFloat(reports[idx]['reste-encaisser']) || 0;

      reports[idx].statut = statutEl.value;
      reports[idx]['paiement-statut'] = paiementEl.value;
      reports[idx]['facture-creee'] = factureEl.checked;
      reports[idx]['exclu-impaye'] = document.getElementById('quick-exclu-impaye').checked;
      reports[idx]['dossier-assurance'] = document.getElementById('quick-dossier-assurance').checked;
      reports[idx]['devis-a-faire'] = document.getElementById('quick-devis-a-faire').checked;
      reports[idx]['tel-interlocuteur'] = telInterlocuteurEl.value.trim();
      const pieceSuiviEl = document.getElementById('quick-piece-suivi');
      if(reports[idx]['commande-piece']){
        reports[idx]['piece-suivi-statut'] = (statutEl.value === 'Terminée' && !reports[idx]['dossier-assurance']) ? 'posee' : (pieceSuiviEl ? pieceSuiviEl.value : reports[idx]['piece-suivi-statut']);
      }
      reports[idx]['type-client'] = typeClientEl.value;
      if(typeClientEl.value === 'professionnel'){
        reports[idx]['entreprise-nom'] = document.getElementById('quick-entreprise-nom').value.trim();
        reports[idx]['entreprise-siret'] = document.getElementById('quick-entreprise-siret').value.trim();
      } else {
        reports[idx]['entreprise-nom'] = '';
        reports[idx]['entreprise-siret'] = '';
      }

      const remboursementToggle = document.getElementById('quick-remboursement-toggle');
      if(remboursementToggle.checked){
        reports[idx]['remboursement-motif'] = document.getElementById('quick-remboursement-motif').value.trim();
        reports[idx]['remboursement-montant'] = document.getElementById('quick-remboursement-montant').value || '0';
        reports[idx]['remboursement-categorie'] = document.getElementById('quick-remboursement-categorie').value;
      } else {
        reports[idx]['remboursement-motif'] = '';
        reports[idx]['remboursement-montant'] = '';
        reports[idx]['remboursement-categorie'] = '';
      }

      // Le délai d'archivage démarre uniquement quand le dossier est Terminé ET la facture créée
      // (calculé automatiquement à chaque sauvegarde dans reportToRow, plus besoin de le gérer ici)

      const total = parseFloat(reports[idx]['cout-total']) || 0;
      let reste = 0;
      if(paiementEl.value === 'Acompte'){
        const acompte = parseFloat(reports[idx]['acompte-montant']) || 0;
        reste = total - acompte;
      } else if(paiementEl.value === 'Non_paye'){
        reste = total;
      }
      if(reste < 0) reste = 0;
      reports[idx]['reste-encaisser'] = reste.toFixed(2);
      if(reste < resteAvantModifQuick - 0.01){
        reports[idx].date_dernier_encaissement = todayISO();
      }

      quickBtn.disabled = true;
      const texteOriginal = quickBtn.textContent;
      quickBtn.textContent = 'Enregistrement…';
      await saveReportToSupabase(reports[idx]);
      quickBtn.disabled = false;
      quickBtn.textContent = texteOriginal;
      showToast('Dossier mis à jour');
      showDetail(reports[idx]);
    });
  }
}

// Un dossier a-t-il déjà un RDV "pose pièce" programmé (non annulé) ?
async function hasScheduledPosePieceRdv(r){
  if(!agendaRdvs.length){ try{ agendaRdvs = await loadAgendaFromSupabase(); }catch(e){} }
  return agendaRdvs.some(rdv => rdvPosePieceCorrespond(rdv, r));
}

async function showDetail(r){
  await ensureFullReportLoaded(r);
  currentDetailReport = r;
  renderDetailContent(r);
  showView('detail');
  document.getElementById('detail-pose-piece-btn').style.display = (r.statut === 'Attente_piece') ? 'inline-flex' : 'none';
  const rdvPoseBtn = document.getElementById('detail-rdv-pose-btn');
  if(r.statut === 'Attente_piece'){
    const dejaProgramme = await hasScheduledPosePieceRdv(r);
    rdvPoseBtn.style.display = dejaProgramme ? 'none' : 'inline-flex';
  } else {
    rdvPoseBtn.style.display = 'none';
  }
  const isTermine = ['Terminée','Non_reparable'].includes(r.statut);
  document.getElementById('detail-email-btn').style.display = isTermine ? 'inline-flex' : 'none';
  document.getElementById('detail-archiver-btn').style.display = isTermine ? 'inline-flex' : 'none';
  document.getElementById('detail-rouvrir-sav-btn').style.display = ['Terminée','Non_reparable','archivé'].includes(r.statut) ? 'inline-flex' : 'none';
  document.getElementById('attestation-btn').style.display = r.statut === 'Non_reparable' ? 'inline-flex' : 'none';
  updateFactureButtons(r);
  updateDevisButtons(r);
  updateTerminerButton(r);
  window.scrollTo({top:0, behavior:'smooth'});

  // Si l'email affiché diffère de celui, à jour, de la fiche client liée, on le corrige à l'écran
  // (sans bloquer l'ouverture du CR — se met à jour dès que la réponse arrive)
  if(r.client_id){
    getEmailAJour(r).then(emailAJour => {
      if(emailAJour && emailAJour !== r.email && currentDetailReport === r){
        const el = document.getElementById('detail-email-value');
        if(el) el.textContent = emailAJour;
      }
    });
  }
}

function updateTerminerButton(r){
  applyTerminerStyle(document.getElementById('detail-email-btn'), r);
}

function applyTerminerStyle(btn, r){
  if(!btn) return;
  if(r.documents_envoyes){
    btn.style.background = 'var(--green)';
    btn.style.borderColor = 'var(--green)';
    btn.style.color = '#0d1b2a';
  } else {
    btn.style.background = 'var(--orange)';
    btn.style.borderColor = 'var(--orange)';
    btn.style.color = 'var(--navy)';
  }
}

document.getElementById('detail-back').addEventListener('click', () => {
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.querySelector('.tab-btn[data-view="list"]').classList.add('active');
  document.getElementById('view-list').classList.add('active');
  renderList();
});

// ---------- Panneau "Documents" (facture / devis) ----------
document.getElementById('detail-documents-btn').addEventListener('click', () => {
  document.getElementById('documents-modal').style.display = 'flex';
});
document.getElementById('documents-modal-close').addEventListener('click', () => {
  document.getElementById('documents-modal').style.display = 'none';
});
document.getElementById('documents-modal').addEventListener('click', (e) => {
  if(e.target.id === 'documents-modal') document.getElementById('documents-modal').style.display = 'none';
  if(e.target.tagName === 'BUTTON' && e.target.id !== 'documents-modal-close'){
    document.getElementById('documents-modal').style.display = 'none';
  }
});

// ---------- Menu "Plus d'actions" ----------
document.getElementById('detail-more-btn').addEventListener('click', () => {
  document.getElementById('more-actions-modal').style.display = 'flex';
});
document.getElementById('more-actions-close').addEventListener('click', () => {
  document.getElementById('more-actions-modal').style.display = 'none';
});
document.getElementById('more-actions-modal').addEventListener('click', (e) => {
  if(e.target.id === 'more-actions-modal') document.getElementById('more-actions-modal').style.display = 'none';
  if(e.target.tagName === 'BUTTON' && e.target.id !== 'more-actions-close'){
    document.getElementById('more-actions-modal').style.display = 'none';
  }
});

document.getElementById('detail-edit').addEventListener('click', () => {
  if(!currentDetailReport) return;
  loadIntoForm(currentDetailReport);
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-form').classList.add('active');
  goToStep(1);
});
document.getElementById('detail-delete-btn').addEventListener('click', () => {
  if(!currentDetailReport) return;
  const label = currentDetailReport._isDraft ? 'brouillon' : 'compte-rendu';
  const name = `${currentDetailReport.prenom||''} ${currentDetailReport.nom||''}`.trim() || 'ce dossier';
  if(!confirm(`Supprimer ce ${label} (${name}) ?`)) return;
  if(!confirm('Confirmer ? Action irréversible.')) return;
  reports = reports.filter(r => r.id !== currentDetailReport.id);
  // localStorage désactivé — données dans Supabase
  deleteReportFromSupabase(currentDetailReport.id);
  if(currentDetailReport._isDraft){ clearDraft(); }
  if(currentId === currentDetailReport.id){ currentId = null; }
  resetForm();
  currentDetailReport = null;
  showToast('Supprimé');
  goToList();
});
document.getElementById('detail-add-appareil-btn').addEventListener('click', () => {
  if(!currentDetailReport) return;
  const r = currentDetailReport;
  showView('form');
  resetForm();
  clearDraft();
  goToStep(1);
  document.getElementById('f-nom').value     = r.nom     || '';
  document.getElementById('f-prenom').value  = r.prenom  || '';
  document.getElementById('f-adresse').value = r.adresse || '';
  document.getElementById('f-cp').value      = r.cp      || '';
  document.getElementById('f-ville').value   = r.ville   || '';
  document.getElementById('f-tel').value     = r.tel     || '';
  document.getElementById('f-email').value   = r.email   || '';
  document.getElementById('f-type-client').value = r['type-client'] || 'particulier';
  document.getElementById('f-entreprise-nom').value = r['entreprise-nom'] || '';
  document.getElementById('f-entreprise-siret').value = r['entreprise-siret'] || '';
  document.getElementById('f-date').value    = r.date    || todayISO();
  document.getElementById('f-technicien').value = r.technicien || 'Jonathan';
  window._currentDossierAppId    = r.dossier_id;
  window._currentDossierClientId = r.client_id;
  showToast('Infos client pré-remplies — saisissez le nouvel appareil');
});

document.getElementById('detail-avis-btn').addEventListener('click', () => {
  if(!currentDetailReport) return;
  const tel = (currentDetailReport.tel || '').replace(/[^\d+]/g, '');
  if(!tel){ showToast('Numéro manquant', true); return; }
  const message = (_agendaConfigCache && _agendaConfigCache.messageAvis) || "Bonjour, j'espère que votre appareil fonctionne parfaitement suite à mon intervention. Si vous êtes satisfait(e), un avis Google me ferait vraiment plaisir, cela ne prend que 30 secondes et me booste pour avoir des interventions toujours plus qualitatives. Bonne journée, Jonathan – Technik-Home https://g.page/r/CZNr2KMTWf7qEBM/review";
  ouvrirSms(tel, message);
});

async function envoyerCrEtFacture(r, btn){
  if(!confirm('Confirmer l\'envoi du compte-rendu et de la facture au client ?')) return;
  showToast('Envoi lancé en arrière-plan — tu peux continuer à utiliser l\'app');
  lancerEnvoiEnArrierePlan(r);
}

document.getElementById('detail-email-btn').addEventListener('click', async () => {
  if(!currentDetailReport) return;
  await envoyerCrEtFacture(currentDetailReport, document.getElementById('detail-email-btn'));
});

// Brouillon auto-sauvegardé en local uniquement (localStorage), au départ du formulaire

// ---------- Waze / Copier adresse / SMS arrivée ----------
// ---------- Adresse pour le GPS : le complément (bât., étage, code…) saisi dans l'adresse est mis de côté ----------
// Mots qui annoncent presque toujours un complément (coupe partout)
const ADR_COMPL_FORT = /\b(b[âa]t(?:iment|\.)?\s*[a-z0-9]?|appt?\.?\s*\d|appartement|app\.?\s*\d|apt\.?\s*\d|[ée]tage|\d+\s*(?:er|e|[eè]me|ème)\s+(?:[ée]t\b|[ée]tage)|[ée]t\.?\s*\d|esc(?:alier|\.)?\s*[a-z0-9]|digicode|interphone|bo[iî]te\s+aux|sonn(?:er|ette)|rdc\b|rez[- ]de[- ]chauss[ée]e|code\s*[:\d]|porte\s+[a-z0-9]\b|porte\s*n)/i;
// Mots qui peuvent faire partie d'un nom de rue : on ne coupe que s'ils suivent un séparateur
const ADR_COMPL_FAIBLE = /[,;\/\-–(]\s*(r[ée]sidence|r[ée]s\.|cour|lot|entr[ée]e|chez|derri[èe]re|au fond|porte|portail|portillon|maison|logement)/i;
function separerComplementAdresse(adresse){
  const t = String(adresse || '').replace(/\s+/g, ' ').trim();
  if(!t) return { rue: '', complement: '' };
  let cut = -1;
  const f = ADR_COMPL_FORT.exec(t); if(f) cut = f.index;
  const w = ADR_COMPL_FAIBLE.exec(t); if(w && (cut === -1 || w.index < cut)) cut = w.index;
  const p = t.indexOf('('); if(p > 0 && (cut === -1 || p < cut)) cut = p;
  if(cut <= 0) return { rue: t, complement: '' };
  const rue = t.slice(0, cut).replace(/[\s,;\/\-–(]+$/, '').trim();
  const complement = t.slice(cut).replace(/^[\s,;\/\-–]+/, '').replace(/^\(|\)$/g, '').trim();
  // Garde-fou : on ne coupe que s'il reste une vraie rue (au moins 4 lettres)
  if(rue.replace(/[^a-zà-ÿ]/gi, '').length < 4) return { rue: t, complement: '' };
  return { rue, complement };
}
// « 9 Rue X bât B 3e étage 59470 Ville » -> « 9 Rue X 59470 Ville »
function adresseGps(addr){
  const t = String(addr || '').replace(/\s+/g, ' ').trim();
  const m = t.match(/\b\d{5}\b/);
  if(!m) return separerComplementAdresse(t).rue;
  const avant = t.slice(0, m.index), apres = t.slice(m.index);
  return (separerComplementAdresse(avant).rue + ' ' + apres).replace(/\s+/g, ' ').trim();
}

function openWaze(addr){
  const encoded = encodeURIComponent(adresseGps(addr));
  window.open('https://waze.com/ul?q=' + encoded + '&navigate=yes', '_blank');
}

function copyAddr(addr){
  if(navigator.clipboard){
    navigator.clipboard.writeText(addr).then(() => showToast('Adresse copiée'));
  } else {
    // fallback
    const el = document.createElement('textarea');
    el.value = addr;
    document.body.appendChild(el);
    el.select();
    document.execCommand('copy');
    document.body.removeChild(el);
    showToast('Adresse copiée');
  }
}

let _smsArrivalTel = '';
let _smsArrivalTelInterlocuteur = '';

function showSmsArrival(tel, telInterlocuteur){
  _smsArrivalTel = tel || '';
  _smsArrivalTelInterlocuteur = telInterlocuteur || '';

  const destField = document.getElementById('sms-arrival-destinataire-field');
  const destSelect = document.getElementById('sms-arrival-destinataire');
  const telInterlocClean = _smsArrivalTelInterlocuteur.replace(/[^\d+]/g, '');
  const telClean = _smsArrivalTel.replace(/[^\d+]/g, '');
  if(telInterlocClean && telInterlocClean !== telClean){
    destSelect.innerHTML = `
      <option value="interlocuteur">Interlocuteur — ${escapeHtml(_smsArrivalTelInterlocuteur)}</option>
      <option value="client">Client — ${escapeHtml(_smsArrivalTel)}</option>
    `;
    destSelect.value = 'interlocuteur';
    destField.style.display = 'block';
  } else {
    destField.style.display = 'none';
  }

  document.getElementById('sms-arrival-modal').style.display = 'flex';
  document.getElementById('sms-arrival-minutes').value = '10';
  document.getElementById('sms-arrival-minutes').focus();
}

function sendSmsArrival(){
  const minutes = parseInt(document.getElementById('sms-arrival-minutes').value, 10) || 10;
  const destField = document.getElementById('sms-arrival-destinataire-field');
  const useInterlocuteur = destField.style.display !== 'none'
    && document.getElementById('sms-arrival-destinataire').value === 'interlocuteur';
  document.getElementById('sms-arrival-modal').style.display = 'none';
  const rawTel = useInterlocuteur ? _smsArrivalTelInterlocuteur : _smsArrivalTel;
  const tel = (rawTel || '').replace(/[^\d+]/g, '');
  if(!tel){ showToast('Numéro de téléphone manquant', true); return; }
  const msg = `Bonjour, c'est Jonathan Technik-home. Vous êtes mon prochain client(e) j'arrive chez vous dans ${minutes} minutes. Merci à tout de suite.`;
  ouvrirSms(tel, msg);
  try{
    if(currentAgendaRdv){ (window._v2Arrive = window._v2Arrive || {})[currentAgendaRdv.app_id] = true; if(typeof v2RdvAgencer === 'function') v2RdvAgencer(); }
  }catch(e){ console.error(e); }
}

async function deleteDetailPhoto(idx){
  if(!currentDetailReport) return;
  if(!confirm('Supprimer cette photo ?')) return;
  currentDetailReport.photos.splice(idx, 1);
  // Sauvegarder dans reports
  const rIdx = reports.findIndex(r => r.id === currentDetailReport.id);
  if(rIdx !== -1){
    reports[rIdx] = currentDetailReport;
    // localStorage désactivé — données dans Supabase
    await saveReportToSupabase(currentDetailReport);
  }
  showToast('Photo supprimée');
  showDetail(currentDetailReport);
}

function formatAge(annees){
  const a = parseInt(annees, 10);
  if(!a && a !== 0) return '—';
  if(a === 0) return 'moins d\'1 an';
  return a === 1 ? '1 an' : `${a} ans`;
}

function formatDuree(minutes){
  const m = parseInt(minutes, 10);
  if(!m || m <= 0) return '—';
  const h = Math.floor(m / 60);
  const rest = m % 60;
  if(h === 0) return `${m} min`;
  if(rest === 0) return `${h} h`;
  return `${h} h ${rest} min`;
}

function formatDelai(jours){
  const j = parseInt(jours, 10);
  if(!j || j <= 0) return '—';
  return j === 1 ? '1 jour' : `${j} jours`;
}

function escapeHtml(str){
  const div = document.createElement('div');
  div.textContent = str;
  return div.innerHTML;
}

// ---------- Toast ----------
function showToast(msg, isError){
  const toast = document.getElementById('toast');
  toast.textContent = msg;
  toast.style.background = isError ? '#e0584f' : '#3fbf6f';
  toast.classList.add('show');
  setTimeout(() => toast.classList.remove('show'), 2200);
}

function getImageDimensions(dataUrl){
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve({width: img.naturalWidth, height: img.naturalHeight});
    img.onerror = reject;
    img.src = dataUrl;
  });
}

// ---------- Export PDF ----------
// Recompresse une image déjà en mémoire (data URL) — utilisé pour alléger le PDF envoyé par email
function recompressDataUrl(dataUrl, maxDim, quality){
  if(!dataUrl || typeof dataUrl !== 'string' || !dataUrl.startsWith('data:image')) return Promise.resolve(dataUrl);
  return new Promise((resolve) => {
    const img = new Image();
    img.onload = () => {
      let { width, height } = img;
      if(width > height && width > maxDim){
        height = Math.round(height * (maxDim / width));
        width = maxDim;
      } else if(height > maxDim){
        width = Math.round(width * (maxDim / height));
        height = maxDim;
      }
      const canvasEl = document.createElement('canvas');
      canvasEl.width = width;
      canvasEl.height = height;
      const cctx = canvasEl.getContext('2d');
      cctx.drawImage(img, 0, 0, width, height);
      resolve(canvasEl.toDataURL('image/jpeg', quality));
    };
    // En cas d'échec, on garde l'image d'origine plutôt que de bloquer tout l'envoi
    img.onerror = () => resolve(dataUrl);
    img.src = dataUrl;
  });
}

async function generatePdfFor(data, mode){
  mode = mode || 'download';
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({unit:'mm', format:'a4'});
  const navy = [13,27,42];
  const orange = [245,166,35];
  const muted = [120,130,140];
  let y = 18;

  // Pour l'envoi par email, on allège les photos (plus rapide à générer et à envoyer sur mobile).
  // Le dossier stocké en base garde ses photos en pleine qualité — seule cette copie utilisée
  // pour CE pdf est réduite.
  let photosPourPdf = data.photos;
  let plaquePhotoPourPdf = data.plaquePhoto;
  let pieceDeposePhotosPourPdf = data.pieceDeposePhotos;
  if(mode === 'email'){
    const EMAIL_MAX_DIM = 800, EMAIL_QUALITY = 0.55;
    const taches = [];
    if(Array.isArray(data.photos) && data.photos.length){
      taches.push(Promise.all(data.photos.map(src => recompressDataUrl(src, EMAIL_MAX_DIM, EMAIL_QUALITY))).then(r => photosPourPdf = r));
    }
    if(data.plaquePhoto){
      taches.push(recompressDataUrl(data.plaquePhoto, EMAIL_MAX_DIM, EMAIL_QUALITY).then(r => plaquePhotoPourPdf = r));
    }
    if(Array.isArray(data.pieceDeposePhotos) && data.pieceDeposePhotos.length){
      taches.push(Promise.all(data.pieceDeposePhotos.map(src => recompressDataUrl(src, EMAIL_MAX_DIM, EMAIL_QUALITY))).then(r => pieceDeposePhotosPourPdf = r));
    }
    await Promise.all(taches);
  }

  // En-tête
  doc.setFillColor(...navy);
  doc.rect(0,0,210,28,'F');
  doc.setTextColor(...orange);
  doc.setFont('helvetica','bold');
  doc.setFontSize(20);
  doc.text('TECHNIK-HOME', 14, 14);
  doc.setFontSize(9);
  doc.setTextColor(255,255,255);
  doc.setFont('helvetica','normal');
  doc.text('165 rue Emile Zola, App. 1, Bât. A, 62300 Lens · 07 59 70 54 97', 14, 21);
  doc.setTextColor(...orange);
  doc.setFont('helvetica','bold');
  doc.text(data.is_sav ? 'Rapport d\'intervention SAV' : 'Compte-rendu d\'intervention', 196, 14, {align:'right'});
  doc.setFont('helvetica','normal');
  doc.setFontSize(10);
  doc.setTextColor(255,255,255);
  doc.text(data.ref || '', 196, 21, {align:'right'});

  y = 38;
  doc.setTextColor(0,0,0);

  function section(title){
    doc.setFillColor(245,245,245);
    doc.rect(14, y, 182, 7, 'F');
    doc.setFont('helvetica','bold');
    doc.setFontSize(11);
    doc.setTextColor(13,27,42);
    doc.text(title, 16, y+5);
    y += 12;
    doc.setFont('helvetica','normal');
    doc.setFontSize(10);
    doc.setTextColor(0,0,0);
  }

  function line(label, value){
    if(y > 280){ doc.addPage(); y = 18; }
    doc.setFont('helvetica','bold');
    doc.text(label + ' :', 16, y);
    doc.setFont('helvetica','normal');
    const lines = doc.splitTextToSize(String(value || '—'), 130);
    doc.text(lines, 65, y);
    y += 6 * lines.length;
  }

  function dateFr(iso){
    if(!iso) return '—';
    const d = new Date(iso);
    return d.toLocaleDateString('fr-FR');
  }

  // Référence / date
  section('Informations générales');
  line('Date d\'intervention', dateFr(data.date));
  line('Heure d\'intervention', data.heure || '—');
  line('Technicien', data.technicien);
  y += 2;

  // Service après-vente : rappel de l'intervention d'origine
  if(data.is_sav){
    const parent = reports.find(x => (x.app_id||x.id) === data.parent_app_id);
    section('Service après-vente');
    if(data.sav_raison) line('Motif', data.sav_raison);
    if(parent){
      line('Intervention d\'origine', dateFr(parent.date) + (parent.ref ? ' (' + parent.ref + ')' : ''));
      const pp = (Array.isArray(parent.piecesPosees) ? parent.piecesPosees : []).map(p => cleanNom(p.nom)).filter(Boolean);
      if(pp.length) line('Pièce posée à l\'origine', pp.join(', '));
    }
    if(data.sav_probleme) line('Problème signalé', data.sav_probleme);
    if(data.sav_resolution) line('Résolution apportée', data.sav_resolution);
    if(data.sav_piece && data.sav_piece.nom) line('Pièce remplacée', cleanNom(data.sav_piece.nom) + (data.sav_piece.facturee ? '' : ' (garantie)'));
    y += 2;
  }

  // Client
  section('Client');
  line('Nom', (data.prenom||'') + ' ' + (data.nom||''));
  line('Adresse', `${data.adresse||''}, ${data.cp||''} ${data.ville||''}`);
  line('Téléphone', data.tel);
  line('Email', data.email);
  y += 2;

  // Appareil
  section('Appareil');
  line('Type', data.appareil);
  line('Marque / Modèle', `${data.marque||''} ${data.modele||''}`);
  line('Numéro de série', data.serie);
  line('Âge approximatif', formatAge(data.age));
  if(plaquePhotoPourPdf){
    if(y + 50 > 280){ doc.addPage(); y = 18; }
    doc.setFont('helvetica','bold');
    doc.text('Plaque signalétique :', 16, y);
    y += 4;
    try{
      const dims = await getImageDimensions(plaquePhotoPourPdf);
      const maxW = 70, maxH = 50;
      let w = dims.width, h = dims.height;
      const ratio = Math.min(maxW / w, maxH / h);
      w = w * ratio;
      h = h * ratio;
      if(y + h > 280){ doc.addPage(); y = 18; }
      doc.addImage(plaquePhotoPourPdf, 'JPEG', 16, y, w, h);
      y += h + 4;
    }catch(e){}
    doc.setFont('helvetica','normal');
  }
  y += 2;

  // Diagnostic
  section('Diagnostic & intervention');
  line('Panne signalée', data.panne);
  line('Diagnostic', data.diagnostic);
  line('Travaux effectués', data.travaux);
  if(data['evenement-exterieur']){
    const labelsEvenement = { climatique: 'Climatique (orage, foudre, inondation...)', electrique: 'Électrique (coupure, surtension répétée du réseau...)', autre: 'Autre' };
    line('Événement extérieur', labelsEvenement[data['evenement-type']] || 'Oui');
    if(data['evenement-details']) line('Détails de l\'événement', data['evenement-details']);
  }
  line('Statut', STATUT_LABELS[data.statut] || data.statut);
  line('Durée', formatDuree(data.duree));
  y += 2;

  // Pièces
  const pdfStockPieces = Array.isArray(data.stockPieces) ? data.stockPieces : (data.stockPiece ? [data.stockPiece] : []);
  if(data.garantie){
    section('Pièces détachées');
    line('Garantie', 'Intervention sous garantie — client non facturé');
    y += 2;
  } else if(pdfStockPieces.length){
    section(pdfStockPieces.length > 1 ? 'Pièces (stock)' : 'Pièce (stock)');
    pdfStockPieces.forEach(p => {
      line('Désignation', cleanNom(p.nom));
      const refClean = cleanRef(p.ref);
      if(refClean) line('Référence', refClean);
    });
    y += 2;
  } else if(data['commande-piece']){
    const pdfPiecesCommandees = piecesCommandeesPourAffichage(data);
    if(pdfPiecesCommandees.length){
      section(pdfPiecesCommandees.length > 1 ? 'Pièces commandées' : 'Pièce commandée');
      pdfPiecesCommandees.forEach(p => {
        line('Désignation', cleanNom(p.nom));
        const refClean = cleanRef(p.ref);
        if(refClean) line('Référence', refClean);
        if(p.prixVente) line('Prix', parseFloat(p.prixVente).toFixed(2) + ' €');
      });
      if(data['piece-cout']) line('Total (livr. incl.)', data['piece-cout'] + ' €');
    } else {
      section('Commande de pièces');
      line('Désignation', data['piece-desc']);
      line('Prix facturé', data['piece-cout'] ? data['piece-cout'] + ' €' : '—');
    }
    y += 2;
  }
  const pdfPiecesPosees = (Array.isArray(data.piecesPosees) && data.piecesPosees.length)
    ? data.piecesPosees
    : (data.pieceDeposeNom ? [{ nom: data.pieceDeposeNom, ref: data.pieceDeposeRef }] : []);
  if(pdfPiecesPosees.length){
    section(pdfPiecesPosees.length > 1 ? 'Pièces posées' : 'Pièce posée');
    pdfPiecesPosees.forEach(p => {
      line('Nom', cleanNom(p.nom));
      const refClean = cleanRef(p.ref);
      if(refClean) line('Référence', refClean);
    });
    y += 2;
  }

  // Facturation (SAV sous garantie : aucun frais pour le client)
  const savGratuit = data.is_sav && (data.garantie || data['paiement-statut'] === 'Gratuit');
  if(savGratuit){
    section('Facturation');
    line('Frais', 'Intervention SAV sous garantie — aucun frais pour le client');
    y += 2;
  } else {
  section('Facturation');
  line('Main d\'œuvre', data['cout-mo'] ? data['cout-mo'] + ' €' : '—');
  prestationsDe(data).forEach(p => line('Prestation : ' + (p.libelle || ''), (parseFloat(p.prix) || 0).toFixed(2) + ' €'));
  line('Pièces facturées', data['cout-pieces'] ? data['cout-pieces'] + ' €' : '—');
  line('Déplacement', data['cout-deplacement'] ? data['cout-deplacement'] + ' €' : '—');
  doc.setFont('helvetica','bold');
  line('Total', data['cout-total'] ? data['cout-total'] + ' €' : '—');
  doc.setFont('helvetica','normal');
  const paiementLabels = {
    'Paye_total':'Payé en totalité',
    'Acompte':`Acompte versé (${data['acompte-montant']||0} €)`,
    'Non_paye':'Non payé / facture à envoyer',
    'Gratuit':'Gratuit (devis / garantie)'
  };
  line('Statut paiement', paiementLabels[data['paiement-statut']] || data['paiement-statut']);
  line('Moyen de paiement', data['paiement-moyen']);
  line('Reste à encaisser', data['reste-encaisser'] ? data['reste-encaisser'] + ' €' : '0.00 €');
  line('Facture créée', data['facture-creee'] ? 'Oui' : 'Non');
  y += 2;
  }

  // Notes
  section('Notes complémentaires');
  line('Remarques', data.notes);
  line('Sous garantie', data.garantie ? 'Oui' : 'Non');
  line('Conseils d\'entretien joints', data['conseils-entretien'] ? 'Oui' : 'Non');
  y += 4;

  // Signature
  if(y > 250){ doc.addPage(); y = 18; }
  doc.setFont('helvetica','bold');
  doc.text('Signature du client :', 16, y);
  y += 4;
  if(data.signature && data.signature.startsWith('data:image')){
    try{
      doc.addImage(data.signature, 'PNG', 16, y, 70, 30);
    }catch(e){}
  } else {
    doc.setDrawColor(200,200,200);
    doc.rect(16, y, 70, 30);
  }

  const filename = `${data.ref || 'compte-rendu'}_${(data.nom||'').toUpperCase()}.pdf`;

  // Photos
  if(photosPourPdf && photosPourPdf.length){
    doc.addPage();
    y = 18;
    doc.setFont('helvetica','bold');
    doc.setFontSize(12);
    doc.text('Photos de l\'intervention', 16, y);
    y += 8;
    const imgW = 85, imgH = 65, gap = 8;
    let col = 0;
    for(const src of photosPourPdf){
      if(y + imgH > 285){
        doc.addPage();
        y = 18;
        col = 0;
      }
      const x = 16 + col * (imgW + gap);
      try{
        const dims = await getImageDimensions(src);
        const ratio = Math.min(imgW / dims.width, imgH / dims.height);
        const w = dims.width * ratio;
        const h = dims.height * ratio;
        doc.addImage(src, 'JPEG', x + (imgW - w) / 2, y + (imgH - h) / 2, w, h);
      }catch(e){
        try{ doc.addImage(src, 'JPEG', x, y, imgW, imgH); }catch(e2){}
      }
      col++;
      if(col >= 2){ col = 0; y += imgH + gap; }
    }
  }

  // Photos de la pièce posée
  if(Array.isArray(pieceDeposePhotosPourPdf) && pieceDeposePhotosPourPdf.length){
    doc.addPage();
    y = 18;
    doc.setFont('helvetica','bold');
    doc.setFontSize(12);
    doc.text('Photos de la pièce posée', 16, y);
    y += 8;
    const imgW = 85, imgH = 65, gap = 8;
    let col = 0;
    for(const src of pieceDeposePhotosPourPdf){
      if(y + imgH > 285){
        doc.addPage();
        y = 18;
        col = 0;
      }
      const x = 16 + col * (imgW + gap);
      try{
        const dims = await getImageDimensions(src);
        const ratio = Math.min(imgW / dims.width, imgH / dims.height);
        const w = dims.width * ratio;
        const h = dims.height * ratio;
        doc.addImage(src, 'JPEG', x + (imgW - w) / 2, y + (imgH - h) / 2, w, h);
      }catch(e){
        try{ doc.addImage(src, 'JPEG', x, y, imgW, imgH); }catch(e2){}
      }
      col++;
      if(col >= 2){ col = 0; y += imgH + gap; }
    }
  }

  // Fusion avec le PDF de conseils d'entretien si demandé (téléchargement uniquement —
  // pour l'envoi par email, c'est la fonction Edge qui joint les conseils séparément)
  if(data['conseils-entretien'] && mode !== 'email'){
    try{
      await chargerLib('pdflib');
      const { PDFDocument } = window.PDFLib;
      const mainBytes = doc.output('arraybuffer');
      const mergedPdf = await PDFDocument.create();

      const mainDoc = await PDFDocument.load(mainBytes);
      const mainPages = await mergedPdf.copyPages(mainDoc, mainDoc.getPageIndices());
      mainPages.forEach(p => mergedPdf.addPage(p));

      const conseilsResponse = await fetch('/conseils-entretien.pdf');
      if(!conseilsResponse.ok) throw new Error('PDF conseils entretien introuvable');
      const conseilsBytes = await conseilsResponse.arrayBuffer();
      const conseilsDoc = await PDFDocument.load(conseilsBytes);
      const conseilsPages = await mergedPdf.copyPages(conseilsDoc, conseilsDoc.getPageIndices());
      conseilsPages.forEach(p => mergedPdf.addPage(p));

      const mergedBytes = await mergedPdf.save();
      downloadBytes(mergedBytes, filename);
      showToast('PDF généré (avec conseils d\'entretien)');
      return;
    }catch(e){
      console.error(e);
      showToast('Erreur lors de la fusion, PDF généré sans les conseils', true);
    }
  }

  if(mode === 'email') return doc.output('arraybuffer');
  doc.save(filename);
  showToast('PDF généré');
}

document.getElementById('pdf-btn').addEventListener('click', async () => {
  await generatePdfFor(collectFormData());
});

function arrayBufferToBase64(buffer){
  let binary = '';
  const bytes = new Uint8Array(buffer);
  const chunkSize = 0x8000;
  for(let i = 0; i < bytes.length; i += chunkSize){
    binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
  }
  return btoa(binary);
}

function base64ToArrayBuffer(base64){
  const binary = atob(base64);
  const bytes = new Uint8Array(binary.length);
  for(let i = 0; i < binary.length; i++){
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes.buffer;
}

function downloadBytes(bytes, filename){
  const blob = new Blob([bytes], {type:'application/pdf'});
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

// ---------- Initialisation ----------
// Affichage immédiat depuis le cache local (si présent) pendant que Supabase charge
try{
  const cached = []; // localStorage désactivé — chargement depuis Supabase
  if(Array.isArray(cached) && cached.length) reports = cached;
}catch(e){}

renderPhotos();
resetForm();
renderList();
renderAgenda();
goToStep(1);

// Callback appelé une fois les données Supabase chargées (remplace le cache local)
function afterReportsLoaded(){
  // localStorage désactivé — données dans Supabase
  const agendaView = document.getElementById('view-agenda');
  if(agendaView && agendaView.classList.contains('active')) renderAgenda();
  const listView = document.getElementById('view-list');
  if(listView && listView.classList.contains('active')) renderList();
  autoArchiveOldReports();
  autoClasserDevisExpires();
}
initAuth();
// Pré-charger la config agenda dès le démarrage
getAgendaParams().then(updateSlotLabels);

// Sauvegarde automatique du brouillon à chaque modification (debounce)
let draftTimeout = null;
document.getElementById('view-form').addEventListener('input', () => {
  clearTimeout(draftTimeout);
  draftTimeout = setTimeout(saveDraft, 600);
});
document.getElementById('view-form').addEventListener('change', () => {
  clearTimeout(draftTimeout);
  draftTimeout = setTimeout(saveDraft, 600);
});

// Reprise d'un brouillon existant au chargement de la page

// ---------- Modale "Poser la pièce" (reprise d'un dossier en cours) ----------
const MAX_POSE_PIECE_PHOTOS = 2;
let posePiecePhotos = [];

function renderPosePiecePhotoGrid(){
  const grid = document.getElementById('pose-piece-photo-grid');
  grid.innerHTML = '';
  posePiecePhotos.forEach((src, idx) => {
    const div = document.createElement('div');
    div.className = 'photo-thumb';
    div.innerHTML = `<img src="${src}" alt="Photo ${idx+1}"><button class="remove-photo" data-idx="${idx}" aria-label="Supprimer">×</button>`;
    grid.appendChild(div);
  });
  grid.querySelectorAll('.remove-photo').forEach(btn => {
    btn.addEventListener('click', () => {
      posePiecePhotos.splice(parseInt(btn.dataset.idx), 1);
      renderPosePiecePhotoGrid();
    });
  });
  const addLabel = document.querySelector('label[for="pose-piece-photo-input"]');
  if(addLabel){
    addLabel.style.opacity = posePiecePhotos.length >= MAX_POSE_PIECE_PHOTOS ? '0.4' : '1';
    addLabel.style.pointerEvents = posePiecePhotos.length >= MAX_POSE_PIECE_PHOTOS ? 'none' : 'auto';
  }
}

document.getElementById('pose-piece-photo-input').addEventListener('change', async (e) => {
  const files = Array.from(e.target.files);
  const remaining = MAX_POSE_PIECE_PHOTOS - posePiecePhotos.length;
  if(remaining <= 0){
    showToast(`Limite de ${MAX_POSE_PIECE_PHOTOS} photos atteinte`, true);
    e.target.value = '';
    return;
  }
  const toProcess = files.slice(0, remaining);
  for(const file of toProcess){
    try{
      const dataUrl = await resizeImage(file);
      posePiecePhotos.push(dataUrl);
    }catch(err){}
  }
  renderPosePiecePhotoGrid();
  e.target.value = '';
});

// ==================== POSE PIÈCE — LIGNES MULTIPLES ====================
let posePieceRows = [];

function newPosePieceRow(prefill){
  return Object.assign({ id: 'r' + Date.now() + Math.random().toString(36).slice(2,7), nom: '', ref: '', garantie: '3 mois', stockAppId: null, stockType: null }, prefill || {});
}

function renderPosePieceRows(){
  const container = document.getElementById('pose-piece-rows');
  if(!container) return;
  container.innerHTML = posePieceRows.map((row, i) => `
    <div class="pp-row" data-row-id="${row.id}" style="display:flex;gap:0.5rem;margin-bottom:0.5rem;align-items:flex-start;">
      <div style="flex:1;">
        <input type="text" class="pp-row-nom" placeholder="Nom de la pièce" value="${escapeHtml(row.nom)}"
          style="width:100%;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.9rem;box-sizing:border-box;margin-bottom:0.4rem;">
        <input type="text" class="pp-row-ref" placeholder="Référence (optionnel)" value="${escapeHtml(row.ref)}"
          style="width:100%;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.9rem;box-sizing:border-box;margin-bottom:0.4rem;">
        <select class="pp-row-garantie" style="width:100%;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.9rem;box-sizing:border-box;margin-bottom:0.4rem;">
          ${GARANTIE_PRESETS.map(p => `<option value="${p.value}" ${(isGarantiePreset(row.garantie) ? row.garantie : 'autre')===p.value?'selected':''}>${p.label}</option>`).join('')}
        </select>
        <input type="text" class="pp-row-garantie-autre" placeholder="ex : 9 mois" value="${!isGarantiePreset(row.garantie) ? escapeHtml(row.garantie) : ''}"
          style="width:100%;padding:0.55rem 0.7rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);font-size:0.9rem;box-sizing:border-box;display:${!isGarantiePreset(row.garantie) ? 'block' : 'none'};">
      </div>
      ${posePieceRows.length > 1 ? `<button type="button" class="pp-row-remove btn btn-outline" style="padding:0.5rem 0.7rem;color:var(--red,#e05252);">✕</button>` : ''}
    </div>`).join('');

  container.querySelectorAll('.pp-row').forEach(rowEl => {
    const id = rowEl.dataset.rowId;
    const row = posePieceRows.find(r => r.id === id);
    rowEl.querySelector('.pp-row-nom').addEventListener('input', (e) => { row.nom = e.target.value; });
    rowEl.querySelector('.pp-row-ref').addEventListener('input', (e) => { row.ref = e.target.value; });
    const garantieSelect = rowEl.querySelector('.pp-row-garantie');
    const garantieAutre = rowEl.querySelector('.pp-row-garantie-autre');
    garantieSelect.addEventListener('change', (e) => {
      if(e.target.value === 'autre'){
        garantieAutre.style.display = 'block';
        row.garantie = garantieAutre.value.trim() || 'autre';
      } else {
        garantieAutre.style.display = 'none';
        row.garantie = e.target.value;
      }
    });
    garantieAutre.addEventListener('input', (e) => { row.garantie = e.target.value.trim(); });
    rowEl.querySelector('.pp-row-remove')?.addEventListener('click', () => {
      posePieceRows = posePieceRows.filter(r => r.id !== id);
      renderPosePieceRows();
    });
  });
}

document.getElementById('pose-piece-add-row-btn').addEventListener('click', () => {
  posePieceRows.push(newPosePieceRow());
  renderPosePieceRows();
});

function prefillPosePiecePaiement(r){
  document.getElementById('pose-piece-paiement-statut').value = r['paiement-statut'] || 'Paye_total';
  document.getElementById('pose-piece-acompte-montant').value = r['acompte-montant'] || '';
  document.getElementById('pose-piece-paiement-moyen').value = r['paiement-moyen'] || '';
  document.getElementById('pose-piece-paiement-especes').value = r['paiement-especes'] || '';
  document.getElementById('pose-piece-paiement-carte').value = r['paiement-carte'] || '';
  document.getElementById('pose-piece-acompte-field').style.display = (r['paiement-statut'] === 'Acompte') ? 'block' : 'none';
  document.getElementById('pose-piece-mixte-fields').style.display = (r['paiement-moyen'] === 'Mixte') ? 'grid' : 'none';
  updatePosePieceResteAEncaisser();

  // Détection d'un acompte déjà versé -> proposer le solde rapide
  const total = parseFloat(r['cout-total']) || 0;
  const acompte = parseFloat(r['acompte-montant']) || 0;
  const solderBlock = document.getElementById('pose-piece-solder-block');
  const classique = document.getElementById('pose-piece-paiement-classique');
  if(r['paiement-statut'] === 'Acompte' && acompte > 0 && total > acompte){
    const reste = total - acompte;
    const moyenPrecedent = r['paiement-moyen'] || 'Espèces';
    document.getElementById('pose-piece-solder-texte').innerHTML =
      `Déjà versé : <strong>${acompte.toFixed(2)} €</strong> (${moyenPrecedent}). Il reste <strong>${reste.toFixed(2)} €</strong> à encaisser.`;
    solderBlock.dataset.acompte = acompte;
    solderBlock.dataset.moyenPrecedent = moyenPrecedent;
    solderBlock.dataset.reste = reste;
    solderBlock.style.display = 'block';
    classique.style.display = 'none';
  } else {
    solderBlock.style.display = 'none';
    classique.style.display = 'block';
  }
}

function appliquerSolde(moyenChoisi){
  const solderBlock = document.getElementById('pose-piece-solder-block');
  const acompte = parseFloat(solderBlock.dataset.acompte) || 0;
  const reste = parseFloat(solderBlock.dataset.reste) || 0;
  const moyenPrecedent = solderBlock.dataset.moyenPrecedent || 'Espèces';

  let especes = 0, carte = 0;
  if(moyenPrecedent === 'Espèces') especes += acompte; else if(moyenPrecedent === 'Carte bancaire') carte += acompte;
  if(moyenChoisi === 'Espèces') especes += reste; else if(moyenChoisi === 'Carte bancaire') carte += reste;

  document.getElementById('pose-piece-paiement-statut').value = 'Paye_total';
  document.getElementById('pose-piece-acompte-field').style.display = 'none';

  if(especes > 0 && carte > 0){
    document.getElementById('pose-piece-paiement-moyen').value = 'Mixte';
    document.getElementById('pose-piece-paiement-especes').value = especes.toFixed(2);
    document.getElementById('pose-piece-paiement-carte').value = carte.toFixed(2);
    document.getElementById('pose-piece-mixte-fields').style.display = 'grid';
  } else {
    document.getElementById('pose-piece-paiement-moyen').value = especes > 0 ? 'Espèces' : 'Carte bancaire';
    document.getElementById('pose-piece-mixte-fields').style.display = 'none';
  }
  updatePosePieceResteAEncaisser();
  document.getElementById('pose-piece-solder-block').style.display = 'none';
  showToast('Paiement soldé — vérifiez et validez la pièce');
}

document.getElementById('pose-piece-solder-especes-btn').addEventListener('click', () => appliquerSolde('Espèces'));
document.getElementById('pose-piece-solder-carte-btn').addEventListener('click', () => appliquerSolde('Carte bancaire'));
document.getElementById('pose-piece-solder-autre-btn').addEventListener('click', () => {
  document.getElementById('pose-piece-solder-block').style.display = 'none';
  document.getElementById('pose-piece-paiement-classique').style.display = 'block';
});

function updatePosePieceResteAEncaisser(){
  const total = parseFloat(currentDetailReport && currentDetailReport['cout-total']) || 0;
  const statut = document.getElementById('pose-piece-paiement-statut').value;
  let reste = 0;
  if(statut === 'Paye_total' || statut === 'Gratuit'){
    reste = 0;
  } else if(statut === 'Acompte'){
    const acompte = parseFloat(document.getElementById('pose-piece-acompte-montant').value) || 0;
    reste = total - acompte;
  } else if(statut === 'Non_paye'){
    reste = total;
  }
  if(reste < 0) reste = 0;
  document.getElementById('pose-piece-reste-encaisser').value = reste.toFixed(2);
}

document.getElementById('pose-piece-paiement-statut').addEventListener('change', e => {
  document.getElementById('pose-piece-acompte-field').style.display = (e.target.value === 'Acompte') ? 'block' : 'none';
  updatePosePieceResteAEncaisser();
});
document.getElementById('pose-piece-acompte-montant').addEventListener('input', updatePosePieceResteAEncaisser);
document.getElementById('pose-piece-paiement-moyen').addEventListener('change', e => {
  document.getElementById('pose-piece-mixte-fields').style.display = (e.target.value === 'Mixte') ? 'grid' : 'none';
});
document.getElementById('pose-piece-paiement-especes').addEventListener('input', () => {
  const total = parseFloat(currentDetailReport && currentDetailReport['cout-total']) || 0;
  const especes = parseFloat(document.getElementById('pose-piece-paiement-especes').value) || 0;
  const reste = Math.max(0, total - especes);
  document.getElementById('pose-piece-paiement-carte').value = reste.toFixed(2);
});

document.getElementById('detail-pose-piece-btn').addEventListener('click', () => {
  if(!currentDetailReport) return;
  window._posePieceReturnToDossier = false;
  posePieceRows = (Array.isArray(currentDetailReport.piecesPosees) && currentDetailReport.piecesPosees.length)
    ? currentDetailReport.piecesPosees.map(p => newPosePieceRow(p))
    : (currentDetailReport.pieceDeposeNom
        ? [newPosePieceRow({ nom: currentDetailReport.pieceDeposeNom, ref: currentDetailReport.pieceDeposeRef || '' })]
        : [newPosePieceRow()]);
  renderPosePieceRows();
  document.getElementById('pose-piece-statut').value = 'Terminée';
  prefillPosePiecePaiement(currentDetailReport);
  posePiecePhotos = [];
  renderPosePiecePhotoGrid();
  document.getElementById('pose-piece-modal').style.display = 'flex';
});

document.getElementById('pose-piece-cancel-btn').addEventListener('click', () => {
  document.getElementById('pose-piece-modal').style.display = 'none';
});

document.getElementById('pose-piece-save-btn').addEventListener('click', async () => {
  if(!currentDetailReport) return;
  const validRows = posePieceRows.filter(r => r.nom.trim());
  if(!validRows.length){ showToast('Merci de renseigner au moins une pièce', true); return; }

  const idx = reports.findIndex(rep => rep.id === currentDetailReport.id);
  if(idx === -1){ showToast('Compte-rendu introuvable', true); return; }
  const resteAvantModif = parseFloat(reports[idx]['reste-encaisser']) || 0;

  const btn = document.getElementById('pose-piece-save-btn');
  btn.disabled = true;
  btn.textContent = 'Enregistrement…';

  const piecesPosees = validRows.map(r => ({ nom: r.nom.trim(), ref: r.ref.trim(), garantie: r.garantie || '3 mois' }));
  reports[idx].piecesPosees = piecesPosees;
  // Champs legacy conservés pour compatibilité (1ère pièce de la liste)
  reports[idx].pieceDeposeNom = piecesPosees[0].nom;
  reports[idx].pieceDeposeRef = piecesPosees[0].ref;
  reports[idx].pieceDeposePhotos = posePiecePhotos.slice();
  reports[idx].statut = document.getElementById('pose-piece-statut').value;
  if(reports[idx]['commande-piece'] && reports[idx].statut === 'Terminée'){
    reports[idx]['piece-suivi-statut'] = 'posee';
  }
  reports[idx]['paiement-statut'] = document.getElementById('pose-piece-paiement-statut').value;
  reports[idx]['acompte-montant'] = document.getElementById('pose-piece-acompte-montant').value;
  reports[idx]['paiement-moyen'] = document.getElementById('pose-piece-paiement-moyen').value;
  reports[idx]['paiement-especes'] = document.getElementById('pose-piece-paiement-especes').value;
  reports[idx]['paiement-carte'] = document.getElementById('pose-piece-paiement-carte').value;
  reports[idx]['reste-encaisser'] = document.getElementById('pose-piece-reste-encaisser').value;
  const resteApresModif = parseFloat(reports[idx]['reste-encaisser']) || 0;
  if(resteApresModif < resteAvantModif - 0.01){
    reports[idx].date_dernier_encaissement = todayISO();
  }

  // localStorage désactivé — données dans Supabase
  await saveReportToSupabase(reports[idx]);

  // Si le dossier est terminé, marquer aussi le RDV de pose-pièce associé comme effectué
  if(reports[idx].statut === 'Terminée'){
    const rdvLie = getScheduledPosePieceRdv(reports[idx]);
    if(rdvLie && rdvLie.statut !== 'effectue'){
      try{
        await sb.from(RDV_TABLE).update({ statut: 'effectue' }).eq('app_id', rdvLie.app_id);
        rdvLie.statut = 'effectue';
      }catch(e){
        console.error('Erreur mise à jour statut RDV pose-pièce :', e);
      }
    }
  }

  // Mettre à jour le stock pour chaque pièce sélectionnée depuis le stock
  for(const row of validRows){
    if(!row.stockAppId || !row.stockType) continue;
    try{
      if(row.stockType === 'embarque'){
        await decrementStockQuantite('stock_embarque', row.stockAppId);
      } else {
        await decrementStockQuantite('stock_pieces', row.stockAppId);
      }
    }catch(e){
      console.error('Erreur mise à jour stock :', e);
    }
  }
  if(validRows.some(r => r.stockAppId)){
    stockEmbarque = [];
    stockPieces = [];
    showToast('Pièce(s) posée(s) et stock mis à jour');
  } else {
    showToast('Pièce(s) posée(s) enregistrée(s)');
  }

  const stockInput = document.getElementById('pose-piece-stock-search');
  if(stockInput){ delete stockInput.dataset.selectedAppId; delete stockInput.dataset.selectedType; stockInput.value = ''; }

  currentDetailReport = reports[idx];
  document.getElementById('pose-piece-modal').style.display = 'none';
  btn.disabled = false;
  btn.textContent = 'Valider';
  if(window._posePieceReturnToDossier && currentDossierRapports.length){
    showView('dossier');
    renderDossierView();
  } else {
    showDetail(currentDetailReport);
  }
});

// ==================== AVIS CLIENTS — LIGNES MULTIPLES ====================

// ==================== PARAMÈTRES AGENDA (Supabase) ====================

// ---------- Thème du site : événements, dates automatiques ----------
const THEME_EVENEMENTS = [
  { slug: 'noel',      nom: 'Noël',       msg: "La société Technik-Home vous souhaite de bonnes fêtes de fin d'année." },
  { slug: 'nouvelan',  nom: 'Nouvel an',  msg: 'Bonne année ! Technik-Home vous souhaite le meilleur pour cette nouvelle année.' },
  { slug: 'paques',    nom: 'Pâques',     msg: 'Joyeuses Pâques de la part de Technik-Home !' },
  { slug: 'halloween', nom: 'Halloween',  msg: 'Joyeux Halloween de la part de Technik-Home !' }
];
function themeIso(d){ return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); }
function themePaquesDe(an){
  const a = an % 19, b = Math.floor(an / 100), c = an % 100, d = Math.floor(b / 4), e = b % 4, f = Math.floor((b + 8) / 25),
        g = Math.floor((b - f + 1) / 3), h = (19 * a + b - d - g + 15) % 30, i = Math.floor(c / 4), k = c % 4,
        l = (32 + 2 * e + 2 * i - h - k) % 7, m = Math.floor((a + 11 * h + 22 * l) / 451),
        mois = Math.floor((h + l - 7 * m + 114) / 31), jour = ((h + l - 7 * m + 114) % 31) + 1;
  return new Date(an, mois - 1, jour);
}
function themePlageParDefaut(ev, an){
  if(ev === 'noel') return [an + '-12-01', an + '-12-26'];
  if(ev === 'nouvelan') return [an + '-12-27', (an + 1) + '-01-05'];
  if(ev === 'halloween') return [an + '-10-20', an + '-10-31'];
  const p = themePaquesDe(an), d = new Date(p), f = new Date(p);
  d.setDate(d.getDate() - 7); f.setDate(f.getDate() + 3);
  return [themeIso(d), themeIso(f)];
}
function themeFmtCourt(isoStr){
  return new Date(isoStr + 'T00:00:00').toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}
function remplirThemeEvenements(cfg){
  const box = document.getElementById('p-theme-events');
  if(!box) return;
  const an = new Date().getFullYear();
  const st = 'width:100%;padding:0.45rem 0.6rem;border-radius:8px;border:1px solid var(--border);background:var(--bg);color:var(--text);box-sizing:border-box;';
  box.innerHTML = THEME_EVENEMENTS.map(ev => {
    const c = cfg[ev.slug] || {};
    const pl = themePlageParDefaut(ev.slug, an);
    return `<div style="border:1px solid var(--border);border-radius:10px;padding:0.7rem;margin-bottom:0.6rem;">
      <div style="display:flex;align-items:center;gap:0.5rem;margin-bottom:0.5rem;">
        <input type="checkbox" id="p-theme-${ev.slug}-actif" ${c.actif === false ? '' : 'checked'} style="width:1.05rem;height:1.05rem;">
        <label for="p-theme-${ev.slug}-actif" style="font-weight:600;font-size:0.9rem;">${ev.nom}</label>
      </div>
      <div style="display:grid;grid-template-columns:1fr 1fr;gap:0.5rem;margin-bottom:0.4rem;">
        <div><label style="font-size:0.75rem;display:block;margin-bottom:0.2rem;">Du</label><input type="date" id="p-theme-${ev.slug}-debut" value="${escapeHtml(c.debut || '')}" style="${st}"></div>
        <div><label style="font-size:0.75rem;display:block;margin-bottom:0.2rem;">Au</label><input type="date" id="p-theme-${ev.slug}-fin" value="${escapeHtml(c.fin || '')}" style="${st}"></div>
      </div>
      <div style="font-size:0.72rem;color:var(--text-muted);margin-bottom:0.4rem;">Par défaut : du ${themeFmtCourt(pl[0])} au ${themeFmtCourt(pl[1])}</div>
      <label style="font-size:0.75rem;display:block;margin-bottom:0.2rem;">Message du bandeau</label>
      <input type="text" id="p-theme-${ev.slug}-message" value="${escapeHtml(c.message || '')}" placeholder="${escapeHtml(ev.msg)}" style="${st}">
    </div>`;
  }).join('');
  const cur = document.getElementById('p-theme-curseur');
  if(cur) cur.checked = cfg.curseur !== false;
  majThemeStatut();
}
function lireThemeEvenements(){
  const cfg = { curseur: !!(document.getElementById('p-theme-curseur') || {}).checked };
  THEME_EVENEMENTS.forEach(ev => {
    const g = id => document.getElementById(`p-theme-${ev.slug}-${id}`);
    if(!g('actif')) return;
    cfg[ev.slug] = { actif: g('actif').checked, debut: g('debut').value || '', fin: g('fin').value || '', message: g('message').value.trim() };
  });
  return cfg;
}
function majThemeStatut(){
  const el = document.getElementById('p-theme-statut');
  if(!el || !document.getElementById('p-theme-noel-actif')) return;
  const mode = document.getElementById('p-theme-site').value;
  const cfg = lireThemeEvenements();
  const auj = themeIso(new Date()), an = new Date().getFullYear();
  let actif = null;
  if(THEME_EVENEMENTS.some(e => e.slug === mode)) actif = mode;
  else if(mode === 'auto'){
    for(const ev of THEME_EVENEMENTS){
      const c = cfg[ev.slug];
      if(c.actif === false) continue;
      if(c.debut && c.fin){ if(auj >= c.debut && auj <= c.fin){ actif = ev.slug; break; } continue; }
      for(let y = an - 1; y <= an + 1; y++){
        const pl = themePlageParDefaut(ev.slug, y);
        if(auj >= pl[0] && auj <= pl[1]){ actif = ev.slug; break; }
      }
      if(actif) break;
    }
  }
  const nom = actif ? THEME_EVENEMENTS.find(e => e.slug === actif).nom : null;
  el.textContent = nom ? `Actuellement sur le site : ${nom}` : 'Actuellement sur le site : aucun thème (site normal)';
}
document.getElementById('params-panel-site-avis')?.addEventListener('input', majThemeStatut);
document.getElementById('params-panel-site-avis')?.addEventListener('change', majThemeStatut);

// Accordéon des sections de Paramètres
const PARAMS_SECTIONS = [
  { slug: 'agenda', titre: 'Agenda', icone: '' },
  { slug: 'site-avis', titre: 'Site et avis', icone: '' },
  { slug: 'tarifs-em', titre: 'Tarifs', icone: '' },
  { slug: 'gestion', titre: 'Gestion', icone: '' }
];

function renderParamsGrid(){
  const grid = document.getElementById('params-grid');
  grid.innerHTML = PARAMS_SECTIONS.map(s => `
    <div class="params-tile" data-slug="${s.slug}" style="border:1px solid var(--border);border-radius:12px;padding:1rem 0.6rem;text-align:center;cursor:pointer;background:rgba(255,255,255,0.02);">
      
      <div style="font-weight:600;font-size:0.82rem;">${s.titre}</div>
    </div>`).join('');
  grid.querySelectorAll('.params-tile').forEach(el => {
    el.addEventListener('click', () => showParamsPanel(el.dataset.slug));
  });
}

function showParamsPanel(slug){
  document.getElementById('params-grid').style.display = 'none';
  document.getElementById('params-back-btn').style.display = 'inline-block';
  document.querySelectorAll('.settings-section').forEach(el => {
    if(el.id === 'params-panel-' + slug){
      el.style.display = 'block';
      el.classList.add('open');
    } else {
      el.style.display = 'none';
    }
  });
  window.scrollTo({top:0, behavior:'smooth'});
}

function showParamsGridView(){
  document.getElementById('params-grid').style.display = 'grid';
  document.getElementById('params-back-btn').style.display = 'none';
  document.querySelectorAll('.settings-section').forEach(el => { el.style.display = 'none'; });
}

document.getElementById('params-back-btn').addEventListener('click', showParamsGridView);

document.querySelectorAll('.settings-section-header').forEach(header => {
  header.addEventListener('click', () => {
    header.closest('.settings-section').classList.toggle('open');
  });
});

// Chargement de l'onglet Paramètres
document.getElementById('tab-parametres') && document.getElementById('tab-parametres').addEventListener('click', async () => {
  renderParamsGrid();
  showParamsGridView();
  const params = await getAgendaParams();
  // Agenda
  document.getElementById('p-matin-debut').value     = params.matinDebut || '08:00';
  document.getElementById('p-matin-fin').value       = params.matinFin   || '12:00';
  document.getElementById('p-am-debut').value        = params.amDebut    || '12:00';
  document.getElementById('p-am-fin').value          = params.amFin      || '18:00';
  document.getElementById('p-quota-matin').value     = params.quotaMatin    ?? 2;
  document.getElementById('p-quota-am').value        = params.quotaAM       ?? 4;
  document.getElementById('p-quota-matin-sam').value = params.quotaMatinSam ?? 2;
  document.getElementById('p-quota-am-sam').value    = params.quotaAMSam   ?? 2;
  // Banniere fermeture
  document.getElementById('p-theme-site').value = params.themeSite || 'auto';
  remplirThemeEvenements(params.themeConfig || {});
  document.getElementById('p-banniere-active').checked    = params.banniereActive || false;
  document.getElementById('p-banniere-message').value     = params.banniereMessage || '';
  document.getElementById('p-banniere-date-debut').value  = params.banniereDateDebut || '';
  document.getElementById('p-banniere-date-fin').value    = params.banniereDateFin || '';
  // Avis clients
  document.getElementById('p-alerte-avis-active').checked = params.alerteFauxAvisActive || false;
  document.getElementById('p-alerte-avis-texte').value    = params.alerteFauxAvisTexte || '';
  document.getElementById('p-urssaf-taux').value = params.urssafTaux ?? 20;
  { const ca = document.getElementById('p-confirm-active'); if(ca){
    ca.checked = params.confirmationActive ?? false;
    document.getElementById('p-confirm-delai').value = String(params.confirmationDelaiMin ?? 30);
    document.getElementById('p-confirm-connus').checked = params.confirmationClientsConnus ?? true;
  } }
  document.getElementById('p-archivage-delai').value = params.archivageDelaiHeures ?? 48;
  document.getElementById('p-message-avis').value = params.messageAvis ?? "Bonjour, j'espère que votre appareil fonctionne parfaitement suite à mon intervention. Si vous êtes satisfait(e), un avis Google me ferait vraiment plaisir, cela ne prend que 30 secondes et me booste pour avoir des interventions toujours plus qualitatives. Bonne journée, Jonathan – Technik-Home https://g.page/r/CZNr2KMTWf7qEBM/review";
  tarifsLivraisonRows = (params.tarifsLivraison && params.tarifsLivraison.length) ? params.tarifsLivraison.map(t => ({...t})) : defaultTarifsLivraison();
  renderTarifsLivraisonRows();
  document.getElementById('p-numero-facture-override').value = params.numeroFactureOverride ?? '';
  document.getElementById('p-numero-devis-override').value = params.numeroDevisOverride ?? '';
  if(params.logoWaze){
    document.getElementById('p-logo-waze-apercu').src = params.logoWaze;
    document.getElementById('p-logo-waze-apercu').style.display = 'block';
  } else {
    document.getElementById('p-logo-waze-apercu').style.display = 'none';
  }
  document.getElementById('p-rib-titulaire').value = params.ribTitulaire ?? '';
  document.getElementById('p-rib-iban').value = params.ribIban ?? '';
  document.getElementById('p-rib-bic').value = params.ribBic ?? '';
  previewProchainsNumeros(params);
  // Jours bloqués
  renderPJoursBloques(params);
  // Tarifs électroménager
  document.getElementById('p-tarif-cuisson').value      = params.tarifCuisson      ?? 60;
  document.getElementById('p-tarif-lavage').value       = params.tarifLavage       ?? 65;
  document.getElementById('p-tarif-froid').value        = params.tarifFroid        ?? 70;
  { const t = v2Tarifs(params);
    document.getElementById('p-tarif-forfait').value = t.domicile;
    document.getElementById('p-tarif-atelier').value = t.atelier; }
  document.getElementById('p-tarif-deplacement2').value = params.tarifDeplacement2 ?? 25;
  document.getElementById('p-tarif-composant').value    = params.tarifComposant    ?? 35;
  document.getElementById('p-tarif-irreparable').value  = params.tarifIrreparable  ?? 35;
  // Tarifs gaming
  document.getElementById('p-tarif-manette').value      = params.tarifManette      ?? 25;
  document.getElementById('p-tarif-console').value      = params.tarifConsole      ?? 45;
  document.getElementById('p-tarif-microsoudure').value = params.tarifMicrosoudure ?? 35;
  document.getElementById('p-tarif-recup-gaming').value = params.tarifRecupGaming  ?? 25;
  // Tarifs informatique
  document.getElementById('p-tarif-tel').value          = params.tarifTel         ?? 35;
  document.getElementById('p-tarif-pc-portable').value  = params.tarifPcPortable  ?? 50;
  document.getElementById('p-tarif-pc-fixe').value      = params.tarifPcFixe      ?? 45;
  document.getElementById('p-tarif-recup-info').value   = params.tarifRecupInfo   ?? 25;
  // Initialiser dates bloquées
  const t = todayISO();
  document.getElementById('p-bloc-debut').value = t;
  document.getElementById('p-bloc-fin').value   = t;
});

function renderPJoursBloques(params){
  const el = document.getElementById('p-jours-bloques-list');
  if(!el) return;
  const blocs = params.joursBlockes || [];
  if(!blocs.length){ el.innerHTML = '<p style="font-size:0.82rem;color:var(--text-muted);">Aucun jour bloqué.</p>'; return; }
  el.innerHTML = blocs.map((b,i) => {
    const label = b.debut === b.fin ? dateFrLong(b.debut) : `${dateFrLong(b.debut)} → ${dateFrLong(b.fin)}`;
    return `<div style="display:flex;align-items:center;justify-content:space-between;background:rgba(224,88,79,0.1);border-radius:8px;padding:0.45rem 0.7rem;margin-bottom:0.35rem;">
      <span style="font-size:0.83rem;">${escapeHtml(label)}</span>
      <button onclick="removePBloc(${i})" style="background:none;border:none;color:#e0584f;cursor:pointer;font-size:0.95rem;">✕</button>
    </div>`;
  }).join('');
}

window.removePBloc = function(idx){
  if(!_agendaConfigCache) return;
  _agendaConfigCache.joursBlockes.splice(idx,1);
  renderPJoursBloques(_agendaConfigCache);
};

document.getElementById('p-bloc-add-btn') && document.getElementById('p-bloc-add-btn').addEventListener('click', () => {
  const debut = document.getElementById('p-bloc-debut').value;
  const fin   = document.getElementById('p-bloc-fin').value;
  if(!debut){ showToast('Choisissez une date de début', true); return; }
  const finOk = fin && fin >= debut ? fin : debut;
  if(!_agendaConfigCache) return;
  _agendaConfigCache.joursBlockes = _agendaConfigCache.joursBlockes || [];
  _agendaConfigCache.joursBlockes.push({ debut, fin: finOk });
  _agendaConfigCache.joursBlockes.sort((a,b) => a.debut.localeCompare(b.debut));
  renderPJoursBloques(_agendaConfigCache);
});

document.getElementById('p-save-btn') && document.getElementById('p-save-btn').addEventListener('click', async () => {
  const btn = document.getElementById('p-save-btn');

  // Vérification de sécurité : empêcher un numéro de départ inférieur à ce qui existe déjà
  const factureOverrideVal = document.getElementById('p-numero-facture-override').value;
  const devisOverrideVal = document.getElementById('p-numero-devis-override').value;
  const anneeCourante = new Date().getFullYear();

  if(factureOverrideVal){
    try{
      const { data } = await sb.from('factures').select('sequence').eq('annee', anneeCourante).order('sequence', { ascending: false }).limit(1);
      const maxExistant = (data && data.length) ? data[0].sequence : 0;
      if(parseInt(factureOverrideVal) <= maxExistant){
        const ok = confirm(`Attention : le numéro ${factureOverrideVal} est inférieur ou égal à des factures qui existent déjà cette année (jusqu'à ${maxExistant}). Continuer risque de créer un doublon ou un désordre dans la numérotation. Enregistrer quand même ?`);
        if(!ok){ return; }
      }
    }catch(e){ console.error('Erreur vérification numéro facture :', e); }
  }
  if(devisOverrideVal){
    try{
      const { data } = await sb.from('devis').select('sequence').eq('annee', anneeCourante).order('sequence', { ascending: false }).limit(1);
      const maxExistant = (data && data.length) ? data[0].sequence : 0;
      if(parseInt(devisOverrideVal) <= maxExistant){
        const ok = confirm(`Attention : le numéro ${devisOverrideVal} est inférieur ou égal à des devis qui existent déjà cette année (jusqu'à ${maxExistant}). Continuer risque de créer un doublon ou un désordre dans la numérotation. Enregistrer quand même ?`);
        if(!ok){ return; }
      }
    }catch(e){ console.error('Erreur vérification numéro devis :', e); }
  }

  btn.disabled = true; btn.textContent = 'Enregistrement…';
  const params = {
    ...(_agendaConfigCache || {}),
    matinDebut:     document.getElementById('p-matin-debut').value || '08:00',
    matinFin:       document.getElementById('p-matin-fin').value   || '12:00',
    amDebut:        document.getElementById('p-am-debut').value    || '12:00',
    amFin:          document.getElementById('p-am-fin').value      || '18:00',
    quotaMatin:     quotaSaisi('p-quota-matin', 2),
    quotaAM:        quotaSaisi('p-quota-am', 4),
    quotaMatinSam:  quotaSaisi('p-quota-matin-sam', 2),
    quotaAMSam:     quotaSaisi('p-quota-am-sam', 2),
    themeSite:          document.getElementById('p-theme-site').value || 'auto',
    themeConfig:        lireThemeEvenements(),
    banniereActive:     document.getElementById('p-banniere-active').checked,
    banniereMessage:    document.getElementById('p-banniere-message').value.trim(),
    banniereDateDebut:  document.getElementById('p-banniere-date-debut').value || null,
    banniereDateFin:    document.getElementById('p-banniere-date-fin').value   || null,
    alerteFauxAvisActive: document.getElementById('p-alerte-avis-active').checked,
    alerteFauxAvisTexte:  document.getElementById('p-alerte-avis-texte').value.trim(),
    urssafTaux: parseFloat(document.getElementById('p-urssaf-taux').value) || 20,
    archivageDelaiHeures: parseFloat(document.getElementById('p-archivage-delai').value) || 48,
    messageAvis: document.getElementById('p-message-avis').value.trim(),
    tarifsLivraison: tarifsLivraisonRows.filter(t => t.label.trim()),
    numeroFactureOverride: document.getElementById('p-numero-facture-override').value ? parseInt(document.getElementById('p-numero-facture-override').value) : null,
    numeroDevisOverride: document.getElementById('p-numero-devis-override').value ? parseInt(document.getElementById('p-numero-devis-override').value) : null,
    ribTitulaire: document.getElementById('p-rib-titulaire').value.trim(),
    ribIban: document.getElementById('p-rib-iban').value.trim(),
    ribBic: document.getElementById('p-rib-bic').value.trim(),
    tarifCuisson:      parseInt(document.getElementById('p-tarif-forfait').value) || 70,
    tarifLavage:       parseInt(document.getElementById('p-tarif-forfait').value) || 70,
    tarifFroid:        parseInt(document.getElementById('p-tarif-forfait').value) || 70,
    tarifDeplacement2: parseInt(document.getElementById('p-tarif-deplacement2').value) || 25,
    tarifComposant:    parseInt(document.getElementById('p-tarif-composant').value)    || 35,
    tarifIrreparable:  parseInt(document.getElementById('p-tarif-irreparable').value)  || 35,
    tarifManette:      parseInt(document.getElementById('p-tarif-atelier').value) || 35,
    tarifConsole:      parseInt(document.getElementById('p-tarif-atelier').value) || 35,
    tarifMicrosoudure: parseInt(document.getElementById('p-tarif-microsoudure').value) || 35,
    tarifRecupGaming:  parseInt(document.getElementById('p-tarif-recup-gaming').value) || 25,
    tarifTel:          parseInt(document.getElementById('p-tarif-tel').value)          || 35,
    tarifPcPortable:   parseInt(document.getElementById('p-tarif-pc-portable').value)  || 50,
    tarifPcFixe:       parseInt(document.getElementById('p-tarif-pc-fixe').value)      || 45,
    tarifRecupInfo:    parseInt(document.getElementById('p-tarif-recup-info').value)   || 25,
  };
  // Confirmation par email : enregistrée à part, pour ne jamais bloquer les autres paramètres
  const confActive = document.getElementById('p-confirm-active');
  let confErreur = false;
  if(confActive){
    params.confirmationActive = confActive.checked;
    params.confirmationDelaiMin = parseInt(document.getElementById('p-confirm-delai').value) || 30;
    params.confirmationClientsConnus = document.getElementById('p-confirm-connus').checked;
  }
  try{
    await saveAgendaParams(params);
    if(confActive){
      const { error: errConf } = await sb.from('agenda_config').update({
        confirmation_email_active: params.confirmationActive,
        confirmation_delai_min: params.confirmationDelaiMin,
        confirmation_clients_connus: params.confirmationClientsConnus
      }).eq('id', 1);
      if(errConf){ confErreur = true; console.error('Erreur enregistrement confirmation email :', errConf); }
    }
    showToast(confErreur ? 'Paramètres enregistrés, mais pas la confirmation par email (script SQL à lancer ?)' : 'Paramètres enregistrés', confErreur);
    renderAgendaList();
  }catch(e){
    showToast('Erreur sauvegarde', true);
    console.error(e);
  }
  btn.disabled = false; btn.textContent = 'Enregistrer tous les paramètres';
});

async function getAgendaParams(){
  if(_agendaConfigCache) return _agendaConfigCache;
  try{
    const { data, error } = await sb.from(AGENDA_CONFIG_TABLE).select('*').eq('id',1).single();
    if(error) throw error;
    _agendaConfigCache = {
      matinDebut: data.matin_debut || '08:00',
      matinFin:   data.matin_fin   || '12:00',
      amDebut:    data.am_debut    || '12:00',
      amFin:      data.am_fin      || '18:00',
      quotaMatin:    data.quota_matin    ?? 2,
      quotaAM:       data.quota_am       ?? 4,
      quotaMatinSam: data.quota_matin_sam ?? 2,
      quotaAMSam:    data.quota_am_sam   ?? 2,
      themeSite:          data.theme_site          ?? 'auto',
      themeConfig:        (() => { try{ return data.theme_config ? JSON.parse(data.theme_config) : {}; }catch(e){ return {}; } })(),
      banniereActive:     data.banniere_active     ?? false,
      banniereMessage:    data.banniere_message    ?? '',
      banniereDateDebut:  data.banniere_date_debut ?? '',
      banniereDateFin:    data.banniere_date_fin   ?? '',
      alerteFauxAvisActive: data.alerte_faux_avis_active ?? false,
      alerteFauxAvisTexte:  data.alerte_faux_avis_texte  ?? '',
      urssafTaux: data.urssaf_taux ?? 20,
      archivageDelaiHeures: data.archivage_delai_heures ?? 48,
      messageAvis: data.message_avis || null,
      tarifsLivraison: data.tarifs_livraison || null,
      numeroFactureOverride: data.numero_facture_override ?? null,
      logoWaze: data.logo_waze ?? null,
      confirmationActive: data.confirmation_email_active ?? false,
      confirmationDelaiMin: data.confirmation_delai_min ?? 30,
      confirmationClientsConnus: data.confirmation_clients_connus ?? true,
      numeroDevisOverride: data.numero_devis_override ?? null,
      ribTitulaire: data.rib_titulaire ?? '',
      ribIban: data.rib_iban ?? '',
      ribBic: data.rib_bic ?? '',
      joursBlockes:  data.jours_bloques  || [],
      tarifCuisson:      data.tarif_cuisson      ?? 60,
      tarifLavage:       data.tarif_lavage       ?? 65,
      tarifFroid:        data.tarif_froid        ?? 70,
      tarifDeplacement2: data.tarif_deplacement2 ?? 25,
      tarifComposant:    data.tarif_composant    ?? 35,
      tarifIrreparable:  data.tarif_irreparable  ?? 35,
      tarifManette:      data.tarif_manette      ?? 25,
      tarifConsole:      data.tarif_console      ?? 45,
      tarifMicrosoudure: data.tarif_microsoudure ?? 35,
      tarifRecupGaming:  data.tarif_recup_gaming ?? 25,
      tarifTel:          data.tarif_tel          ?? 35,
      tarifPcPortable:   data.tarif_pc_portable  ?? 50,
      tarifPcFixe:       data.tarif_pc_fixe      ?? 45,
      tarifRecupInfo:    data.tarif_recup_info   ?? 25,
    };
  }catch(e){
    console.error('Erreur lecture agenda_config :', e);
    _agendaConfigCache = {
      matinDebut:'08:00', matinFin:'12:00',
      amDebut:'12:00', amFin:'18:00',
      quotaMatin:2, quotaAM:4, quotaMatinSam:2, quotaAMSam:2,
      joursBlockes:[]
    };
  }
  return _agendaConfigCache;
}

async function saveAgendaParams(params){
  _agendaConfigCache = params;
  const row = {
    matin_debut:     params.matinDebut,
    matin_fin:       params.matinFin,
    am_debut:        params.amDebut,
    am_fin:          params.amFin,
    quota_matin:     params.quotaMatin,
    quota_am:        params.quotaAM,
    quota_matin_sam: params.quotaMatinSam,
    quota_am_sam:      params.quotaAMSam,
    theme_site:           params.themeSite || 'auto',
    theme_config:         JSON.stringify(params.themeConfig || {}),
    banniere_active:      params.banniereActive     ?? false,
    banniere_message:     params.banniereMessage    || null,
    banniere_date_debut:  params.banniereDateDebut  || null,
    banniere_date_fin:    params.banniereDateFin    || null,
    alerte_faux_avis_active: params.alerteFauxAvisActive ?? false,
    alerte_faux_avis_texte:  params.alerteFauxAvisTexte  || null,
    urssaf_taux: params.urssafTaux ?? 20,
    archivage_delai_heures: params.archivageDelaiHeures ?? 48,
    message_avis: params.messageAvis || null,
    tarifs_livraison: params.tarifsLivraison || null,
    numero_facture_override: params.numeroFactureOverride ?? null,
    numero_devis_override: params.numeroDevisOverride ?? null,
    rib_titulaire: params.ribTitulaire || null,
    rib_iban: params.ribIban || null,
    rib_bic: params.ribBic || null,
    jours_bloques:     params.joursBlockes,
    tarif_cuisson:      params.tarifCuisson      ?? 60,
    tarif_lavage:       params.tarifLavage       ?? 65,
    tarif_froid:        params.tarifFroid        ?? 70,
    tarif_deplacement2: params.tarifDeplacement2 ?? 25,
    tarif_composant:    params.tarifComposant    ?? 35,
    tarif_irreparable:  params.tarifIrreparable  ?? 35,
    tarif_manette:      params.tarifManette      ?? 25,
    tarif_console:      params.tarifConsole      ?? 45,
    tarif_microsoudure: params.tarifMicrosoudure ?? 35,
    tarif_recup_gaming: params.tarifRecupGaming  ?? 25,
    tarif_tel:          params.tarifTel          ?? 35,
    tarif_pc_portable:  params.tarifPcPortable   ?? 50,
    tarif_pc_fixe:      params.tarifPcFixe       ?? 45,
    tarif_recup_info:   params.tarifRecupInfo    ?? 25,
  };
  const { error } = await sb.from(AGENDA_CONFIG_TABLE).update(row).eq('id',1);
  if(error) throw error;
  updateSlotLabels(params);
}

function updateSlotLabels(params){
  if(!params) return;
  const m  = `Matin · ${params.matinDebut||'08:00'}–${params.matinFin||'12:00'}`;
  const am = `Après-midi · ${params.amDebut||'12:00'}–${params.amFin||'18:00'}`;
  RDV_SLOT_LABELS.matin = m;
  RDV_SLOT_LABELS.apresmidi = am;
  const sel = document.getElementById('newrdv-creneau');
  if(sel){ sel.options[0].text = m; sel.options[1].text = am; }
}

function isDateBlocked(dateISO){
  const params = _agendaConfigCache;
  if(!params) return false;
  return (params.joursBlockes || []).some(b => dateISO >= b.debut && dateISO <= b.fin);
}


// ==================== STOCK PICKER DANS POSE PIÈCE ====================
(function initPosePieceStockPicker(){
  let _ppSearchTimer = null;

  async function renderPPResults(text){
    const input = document.getElementById('pose-piece-stock-search');
    const box   = document.getElementById('pose-piece-stock-results');
    if(!box) return;

    // Charger le stock si pas encore fait
    if(!stockEmbarque.length && !stockPieces.length){
      box.innerHTML = '<div style="padding:0.6rem 0.8rem;color:var(--text-muted);font-size:0.85rem;">Chargement…</div>';
      box.style.display = 'block';
      stockEmbarque = await loadStockEmbarque();
      stockPieces   = await loadStockPieces();
    }

    const embarque = (stockEmbarque || []).filter(p => p.statut === 'en_stock' && (p.quantite ?? 1) > 0);
    const pieces   = (stockPieces   || []).filter(p => (p.quantite ?? 1) > 0);
    const all = [
      ...embarque.map(p => ({ ...p, _type: 'embarque' })),
      ...pieces.map(p   => ({ ...p, _type: 'pieces'   }))
    ];

    const q = (text || '').trim().toLowerCase();
    const filtered = q
      ? all.filter(p => (p.nom||'').toLowerCase().includes(q) || (p.ref||'').toLowerCase().includes(q))
      : all;

    if(!filtered.length){
      box.innerHTML = '<div style="padding:0.6rem 0.8rem;color:var(--text-muted);font-size:0.85rem;">Aucune pièce en stock</div>';
      box.style.display = 'block';
      return;
    }

    box.innerHTML = filtered.map(p => `
      <div class="pp-stock-item" data-app-id="${escapeHtml(p.app_id)}" data-type="${p._type}"
        style="padding:0.55rem 0.8rem;cursor:pointer;border-bottom:1px solid var(--border);font-size:0.88rem;display:flex;justify-content:space-between;align-items:center;">
        <span><strong>${escapeHtml(p.nom||'')}</strong>${p.ref ? ' <span style="color:var(--text-muted);">· '+escapeHtml(p.ref)+'</span>' : ''}</span>
        <span style="font-size:0.78rem;color:var(--text-muted);">${p._type === 'embarque' ? 'Van' : 'Stock'}</span>
      </div>`).join('');
    box.style.display = 'block';

    box.querySelectorAll('.pp-stock-item').forEach(el => {
      el.addEventListener('click', () => {
        const type   = el.dataset.type;
        const source = type === 'embarque' ? stockEmbarque : stockPieces;
        const item   = source.find(p => p.app_id === el.dataset.appId);
        if(!item) return;
        let target = posePieceRows.find(r => !r.nom.trim());
        if(!target){ target = newPosePieceRow(); posePieceRows.push(target); }
        target.nom = item.nom || '';
        target.ref = item.ref || '';
        target.garantie = item.garantie || '3 mois';
        target.stockAppId = item.app_id;
        target.stockType = type;
        renderPosePieceRows();
        if(input){ input.value = ''; }
        box.style.display = 'none';
      });
    });
  }

  document.addEventListener('click', e => {
    const box = document.getElementById('pose-piece-stock-results');
    if(box && !box.contains(e.target) && e.target.id !== 'pose-piece-stock-search'){
      box.style.display = 'none';
    }
  });

  const modal = document.getElementById('pose-piece-modal');
  if(modal){
    const observer = new MutationObserver(() => {
      const input = document.getElementById('pose-piece-stock-search');
      if(!input || input._ppInit) return;
      input._ppInit = true;
      input.addEventListener('input', () => {
        clearTimeout(_ppSearchTimer);
        _ppSearchTimer = setTimeout(() => renderPPResults(input.value), 200);
      });
      input.addEventListener('focus', () => { if(!(input.value||'').trim()) renderPPResults(''); });
    });
    observer.observe(modal, { attributes: true, attributeFilter: ['style'] });
  }
})();

// ==================== MODULE DOSSIERS ====================
const DOSSIERS_TABLE = 'dossiers';

async function loadDossiers(){
  try{
    const { data, error } = await sb.from(DOSSIERS_TABLE).select('*').order('created_at', { ascending: false });
    if(error) throw error;
    dossiers = data || [];
  }catch(e){ console.error('Erreur chargement dossiers :', e); }
}

// --- Ouvrir le formulaire nouveau dossier ---
function openNouveauDossier(){
  showView('nouveau-dossier');
  document.getElementById('nd-nom').value = '';
  document.getElementById('nd-prenom').value = '';
  document.getElementById('nd-adresse').value = '';
  document.getElementById('nd-cp').value = '';
  document.getElementById('nd-ville').value = '';
  document.getElementById('nd-tel').value = '';
  document.getElementById('nd-email').value = '';
  document.getElementById('nd-date').value = todayISO();
  document.getElementById('nd-technicien').value = 'Jonathan';
  document.getElementById('nd-client-search').value = '';
  delete document.getElementById('nd-client-search').dataset.selectedClientId;
}

// --- Autocomplete client dans nouveau dossier ---
(function initNDClientSearch(){
  const input = document.getElementById('nd-client-search');
  const box   = document.getElementById('nd-client-results');
  if(!input || !box) return;
  let timer = null;
  function renderResults(q){
    const list = q ? allClients.filter(c =>
      (c.nom||'').toLowerCase().includes(q) ||
      (c.prenom||'').toLowerCase().includes(q) ||
      (c.tel||'').includes(q) ||
      (c.email||'').toLowerCase().includes(q)) : [];
    if(!list.length){ box.style.display = 'none'; return; }
    box.innerHTML = list.map(c => `
      <div class="nd-client-item" data-app-id="${escapeHtml(c.app_id)}"
        style="padding:0.55rem 0.8rem;cursor:pointer;border-bottom:1px solid var(--border);font-size:0.88rem;">
        <strong>${escapeHtml(clientDisplayName(c))}</strong>
        <span style="color:var(--text-muted);font-size:0.8rem;margin-left:0.4rem;">${escapeHtml(c.tel||'')} ${escapeHtml(c.ville||'')}</span>
      </div>`).join('');
    box.style.display = 'block';
    box.querySelectorAll('.nd-client-item').forEach(el => {
      el.addEventListener('click', () => {
        const c = allClients.find(x => x.app_id === el.dataset.appId);
        if(!c) return;
        document.getElementById('nd-prenom').value  = c.prenom  || '';
        document.getElementById('nd-nom').value     = c.nom     || '';
        document.getElementById('nd-tel').value     = c.tel     || '';
        document.getElementById('nd-email').value   = c.email   || '';
        document.getElementById('nd-adresse').value = c.adresse || '';
        document.getElementById('nd-cp').value      = c.cp      || '';
        document.getElementById('nd-ville').value   = c.ville   || '';
        input.value = clientDisplayName(c);
        input.dataset.selectedClientId = c.app_id;
        box.style.display = 'none';
        showToast('Infos client pré-remplies');
      });
    });
  }
  input.addEventListener('input', () => {
    clearTimeout(timer);
    timer = setTimeout(async () => { await loadClients(); renderResults(input.value.trim().toLowerCase()); }, 200);
  });
  input.addEventListener('focus', async () => { await loadClients(); renderResults(input.value.trim().toLowerCase()); });
  document.addEventListener('click', e => { if(!box.contains(e.target) && e.target !== input) box.style.display = 'none'; });
})();

// Autocomplete adresse dans nouveau dossier
setupAdresseAutocomplete('nd-adresse', 'nd-cp', 'nd-ville', 'nd-adresse-suggestions');

// Retour depuis nouveau dossier
document.getElementById('nouveau-dossier-back').addEventListener('click', () => {
  showView('list'); renderList();
});

// Sauvegarder le dossier et ouvrir le formulaire CR
document.getElementById('nd-save-btn').addEventListener('click', async () => {
  const nom    = document.getElementById('nd-nom').value.trim();
  const prenom = document.getElementById('nd-prenom').value.trim();
  if(!nom && !prenom){ showToast('Renseignez au moins le nom ou le prénom', true); return; }

  const btn = document.getElementById('nd-save-btn');
  btn.disabled = true; btn.textContent = 'Création…';

  // Créer ou retrouver le client
  const preselectedClientId = document.getElementById('nd-client-search').dataset.selectedClientId;
  const tel   = document.getElementById('nd-tel').value.trim();
  const email = document.getElementById('nd-email').value.trim();
  const adresse = document.getElementById('nd-adresse').value.trim();
  const cp    = document.getElementById('nd-cp').value.trim();
  const ville = document.getElementById('nd-ville').value.trim();

  let clientId = preselectedClientId || await findOrCreateClient(nom, prenom, tel, email, adresse, cp, ville);

  // Créer le dossier dans Supabase
  const dossierAppId = 'dos_' + Date.now();
  try{
    const { error } = await sb.from(DOSSIERS_TABLE).insert({
      app_id: dossierAppId,
      client_id: clientId || null,
      date: document.getElementById('nd-date').value || todayISO(),
      technicien: document.getElementById('nd-technicien').value.trim() || 'Jonathan'
    });
    if(error) throw error;
  }catch(e){
    showToast('Erreur création dossier', true);
    console.error(e);
    btn.disabled = false; btn.textContent = 'Créer le dossier & ajouter un appareil →';
    return;
  }

  // Pré-remplir le formulaire CR avec les infos client et le dossier_id
  showView('form');
  resetForm();
  clearDraft();
  goToStep(1);
  // Pré-remplir les champs client
  document.getElementById('f-nom').value     = nom;
  document.getElementById('f-prenom').value  = prenom;
  document.getElementById('f-adresse').value = adresse;
  document.getElementById('f-cp').value      = cp;
  document.getElementById('f-ville').value   = ville;
  document.getElementById('f-tel').value     = tel;
  document.getElementById('f-email').value   = email;
  document.getElementById('f-date').value    = document.getElementById('nd-date').value || todayISO();
  document.getElementById('f-technicien').value = document.getElementById('nd-technicien').value.trim() || 'Jonathan';
  // Stocker le dossier_id pour le lier au CR à la sauvegarde
  window._currentDossierAppId = dossierAppId;
  window._currentDossierClientId = clientId;

  btn.disabled = false; btn.textContent = 'Créer le dossier & ajouter un appareil →';
  showToast('Dossier créé — renseignez l\'appareil');
});

// --- Vue dossier (multi-appareils) ---
function showDossier(rapportsList){
  currentDossierRapports = rapportsList;
  activeDossierTabIdx = 0;
  showView('dossier');
  renderDossierView();
}

function renderDossierView(){
  const first = currentDossierRapports[0];
  // Header
  const header = document.getElementById('dossier-header');
  const dateFmt = first.date ? new Date(first.date).toLocaleDateString('fr-FR',{day:'numeric',month:'long',year:'numeric'}) : '';
  header.innerHTML = `
    <div style="font-size:1.05rem;font-weight:700;">${escapeHtml(first.prenom||'')} ${escapeHtml(first.nom||'')}</div>
    <div style="font-size:0.85rem;color:var(--text-muted);">${dateFmt}${first.ville ? ' · '+escapeHtml(first.ville) : ''}${first.tel ? ' · '+escapeHtml(first.tel) : ''}</div>
  `;
  // Onglets
  const tabs = document.getElementById('dossier-tabs');
  tabs.innerHTML = currentDossierRapports.map((r, i) => `
    <div class="dossier-tab${i === activeDossierTabIdx ? ' active' : ''}" data-idx="${i}"
      style="padding:0.7rem 1.2rem;font-size:0.88rem;font-weight:${i===activeDossierTabIdx?'600':'400'};
             border-bottom:${i===activeDossierTabIdx?'3px solid var(--orange)':'3px solid transparent'};
             cursor:pointer;white-space:nowrap;
             color:${i===activeDossierTabIdx?'var(--orange)':'var(--text-muted)'};
             transition:all .15s;margin-bottom:-2px;
             background:${i===activeDossierTabIdx?'rgba(245,166,35,0.06)':'transparent'};
             border-radius:4px 4px 0 0;">
      ${escapeHtml(r.appareil||'Appareil '+(i+1))}
    </div>`).join('');
  tabs.querySelectorAll('.dossier-tab').forEach(tab => {
    tab.addEventListener('click', () => {
      activeDossierTabIdx = parseInt(tab.dataset.idx);
      renderDossierView();
    });
  });
  // Contenu de l'onglet actif
  renderDossierAppareilContent(currentDossierRapports[activeDossierTabIdx]);
}

async function renderDossierAppareilContent(r){
  const el = document.getElementById('dossier-appareil-content');
  // Réutiliser showDetail mais dans ce conteneur
  el.innerHTML = '';
  // Boutons actions
  const isTermine = ['Terminée','Non_reparable'].includes(r.statut);
  const dejaProgrammePose = r.statut === 'Attente_piece' ? await hasScheduledPosePieceRdv(r) : false;
  const actionsDiv = document.createElement('div');
  actionsDiv.style.cssText = 'display:flex;gap:0.5rem;flex-wrap:wrap;margin-bottom:0.8rem;';
  actionsDiv.innerHTML = `
    <button class="btn btn-primary doss-edit-btn" style="flex:1;min-width:120px;">Modifier</button>
    <button class="btn btn-outline doss-documents-btn" style="flex:1;min-width:120px;">Documents</button>
    <button class="btn btn-outline doss-email-btn" style="flex:1;min-width:160px;">Envoyer CR+Facture</button>
    <button class="btn btn-secondary doss-sms-btn">J'arrive</button>
    <button class="btn btn-secondary doss-avis-btn">Avis</button>
    ${r.statut === 'Non_reparable' ? '<button class="btn btn-outline doss-attestation-btn" style="flex:1;min-width:160px;border-color:#e0584f;color:#e0584f;">Attestation</button>' : ''}
    ${isTermine ? '<button class="btn btn-outline doss-archiver-btn" style="font-size:0.82rem;">Archiver</button>' : ''}
    ${r.statut === 'archivé' ? '<button class="btn btn-outline doss-sav-btn" style="border-color:#e0584f;color:#e0584f;">Rouvrir SAV</button>' : ''}
    <button class="btn btn-danger doss-delete-btn" style="width:100%;">Supprimer cet appareil</button>
  `;
  el.appendChild(actionsDiv);

  if(r.statut === 'Attente_piece'){
    const posePieceDiv = document.createElement('div');
    posePieceDiv.style.cssText = 'display:flex;flex-direction:column;gap:0.6rem;margin-bottom:0.8rem;';
    posePieceDiv.innerHTML = `
      <button class="btn btn-secondary doss-pose-btn" style="width:100%;font-size:1rem;font-weight:700;padding:0.85rem 1rem;box-shadow:0 4px 14px rgba(26,115,200,0.35);letter-spacing:0.01em;">Poser la pièce</button>
      ${!dejaProgrammePose ? '<button class="btn btn-outline doss-rdv-pose-btn" style="font-size:0.82rem;">RDV pose pièce</button>' : ''}
    `;
    el.appendChild(posePieceDiv);
  }

  // Attacher les events
  actionsDiv.querySelector('.doss-edit-btn')?.addEventListener('click', () => {
    currentDetailReport = r;
    showView('form');
    resetForm();
    clearDraft();
    loadIntoForm(r);
    goToStep(1);
  });
  actionsDiv.querySelector('.doss-attestation-btn')?.addEventListener('click', () => {
    currentDetailReport = r;
    document.getElementById('attestation-modal').style.display = 'flex';
    initSignatureCanvas();
  });
  actionsDiv.querySelector('.doss-delete-btn')?.addEventListener('click', () => {
    const name = `${r.prenom||''} ${r.nom||''}`.trim() || 'ce dossier';
    const appareilLabel = r.appareil ? ` (${r.appareil})` : '';
    if(!confirm(`Supprimer le compte-rendu de ${name}${appareilLabel} ?`)) return;
    if(!confirm('Confirmer ? Action irréversible.')) return;

    reports = reports.filter(rep => rep.id !== r.id);
    deleteReportFromSupabase(r.id);
    currentDossierRapports = currentDossierRapports.filter(rep => rep.id !== r.id);
    showToast('Appareil supprimé');

    if(currentDossierRapports.length){
      if(activeDossierTabIdx >= currentDossierRapports.length) activeDossierTabIdx = currentDossierRapports.length - 1;
      renderDossierView();
    } else {
      goToList();
    }
  });
  actionsDiv.querySelector('.doss-documents-btn')?.addEventListener('click', () => {
    currentDetailReport = r;
    updateFactureButtons(r);
    updateDevisButtons(r);
    document.getElementById('documents-modal').style.display = 'flex';
  });
  actionsDiv.querySelector('.doss-email-btn')?.addEventListener('click', async (e) => {
    currentDetailReport = r;
    await envoyerCrEtFacture(r, e.currentTarget);
  });
  applyTerminerStyle(actionsDiv.querySelector('.doss-email-btn'), r);
  actionsDiv.querySelector('.doss-sms-btn')?.addEventListener('click', () => {
    currentDetailReport = r;
    const tel = (r.tel || '').replace(/[^\d+]/g, '');
    if(!tel){ showToast('Numéro manquant', true); return; }
    showSmsArrival(tel, r['tel-interlocuteur'] || '');
  });
  actionsDiv.querySelector('.doss-avis-btn')?.addEventListener('click', () => {
    const tel = (r.tel || '').replace(/[^\d+]/g, '');
    if(!tel){ showToast('Numéro manquant', true); return; }
    const message = (_agendaConfigCache && _agendaConfigCache.messageAvis) || "Bonjour, j'espère que votre appareil fonctionne parfaitement suite à mon intervention. Si vous êtes satisfait(e), un avis Google me ferait vraiment plaisir, cela ne prend que 30 secondes et me booste pour avoir des interventions toujours plus qualitatives. Bonne journée, Jonathan – Technik-Home https://g.page/r/CZNr2KMTWf7qEBM/review";
    ouvrirSms(tel, message);
  });
  el.querySelector('.doss-pose-btn')?.addEventListener('click', () => {
    currentDetailReport = r;
    window._posePieceReturnToDossier = true;
    posePieceRows = (Array.isArray(r.piecesPosees) && r.piecesPosees.length)
      ? r.piecesPosees.map(p => newPosePieceRow(p))
      : (r.pieceDeposeNom ? [newPosePieceRow({ nom: r.pieceDeposeNom, ref: r.pieceDeposeRef || '' })] : [newPosePieceRow()]);
    renderPosePieceRows();
    prefillPosePiecePaiement(r);
    posePiecePhotos = [];
    renderPosePiecePhotoGrid();
    document.getElementById('pose-piece-modal').style.display = 'flex';
  });
  el.querySelector('.doss-rdv-pose-btn')?.addEventListener('click', () => {
    currentDetailReport = r;
    document.getElementById('detail-rdv-pose-btn').click();
  });
  actionsDiv.querySelector('.doss-archiver-btn')?.addEventListener('click', async () => {
    currentDetailReport = r;
    await archiverCR(r);
    renderDossierAppareilContent(r);
  });
  actionsDiv.querySelector('.doss-sav-btn')?.addEventListener('click', async () => {
    currentDetailReport = r;
    await rouvrirSAV(r);
    renderDossierAppareilContent(r);
  });

  // Détail
  const detailDiv = document.createElement('div');
  detailDiv.id = 'detail-content-dossier';
  el.appendChild(detailDiv);
  // Utiliser la fonction existante de rendu de détail
  await ensureFullReportLoaded(r);
  renderDetailContent(r, detailDiv);
}

// Fonctions helpers pour archiver/rouvrir depuis la vue dossier
async function archiverCR(r){
  if(!confirm('Archiver cet appareil ?')) return;
  const dateArchivage = todayISO();
  try{
    await sb.from(TABLE).update({ statue: 'archivé', date_archivage: dateArchivage }).eq('app_id', r.app_id||r.id);
    r.statut = 'archivé'; r.date_archivage = dateArchivage;
    showToast('Archivé');
    renderList();
  }catch(e){ showToast('Erreur archivage', true); }
}

async function rouvrirSAV(r){
  savOriginReport = (r.is_sav && r.parent_app_id && reports.find(x => (x.app_id||x.id) === r.parent_app_id)) || r;
  document.getElementById('sav-motif-select').value = 'piece_defectueuse';
  document.getElementById('sav-motif-autre-field').style.display = 'none';
  document.getElementById('sav-motif-autre').value = '';
  document.getElementById('sav-probleme-text').value = '';
  document.getElementById('sav-modal').style.display = 'flex';
}

// Bouton retour depuis vue dossier
document.getElementById('dossier-back').addEventListener('click', () => {
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.view === 'list'));
  showView('list');
  renderList();
});

// Bouton + Appareil dans vue dossier
document.getElementById('dossier-add-appareil-btn').addEventListener('click', () => {
  if(!currentDossierRapports.length) return;
  const first = currentDossierRapports[0];
  // Pré-remplir le formulaire avec les infos client du dossier
  showView('form');
  resetForm();
  clearDraft();
  goToStep(1);
  document.getElementById('f-nom').value     = first.nom     || '';
  document.getElementById('f-prenom').value  = first.prenom  || '';
  document.getElementById('f-adresse').value = first.adresse || '';
  document.getElementById('f-cp').value      = first.cp      || '';
  document.getElementById('f-ville').value   = first.ville   || '';
  document.getElementById('f-tel').value     = first.tel     || '';
  document.getElementById('f-email').value   = first.email   || '';
  document.getElementById('f-date').value    = first.date    || todayISO();
  window._currentDossierAppId    = first.dossier_id;
  window._currentDossierClientId = first.client_id;
  showToast('Infos client pré-remplies — saisissez le nouvel appareil');
});

// ==================== ARCHIVAGE & SAV ====================

// Archivage manuel depuis le détail
document.getElementById('detail-archiver-btn').addEventListener('click', async () => {
  if(!currentDetailReport) return;
  if(!confirm('Archiver ce dossier ? Il sera masqué de la liste principale et visible dans la fiche client.')) return;
  const dateArchivage = new Date().toISOString().slice(0,10);
  const updates = { statue: 'archivé', date_archivage: dateArchivage };
  try{
    const { error } = await sb.from(TABLE).update(updates).eq('app_id', currentDetailReport.app_id || currentDetailReport.id);
    if(error) throw error;
    const idx = reports.findIndex(r => (r.app_id||r.id) === (currentDetailReport.app_id||currentDetailReport.id));
    if(idx !== -1){ reports[idx].statut = 'archivé'; reports[idx].date_archivage = dateArchivage; }
    showToast('Dossier archivé');
    showView('list');
    renderList();
  }catch(e){ console.error('Erreur archivage :', e); showToast('Erreur archivage', true); }
});

// Rouvrir en SAV
let savOriginReport = null;

document.getElementById('detail-rouvrir-sav-btn').addEventListener('click', () => {
  if(!currentDetailReport) return;
  const cd = currentDetailReport;
  savOriginReport = (cd.is_sav && cd.parent_app_id && reports.find(x => (x.app_id||x.id) === cd.parent_app_id)) || cd;
  document.getElementById('sav-motif-select').value = 'piece_defectueuse';
  document.getElementById('sav-motif-autre-field').style.display = 'none';
  document.getElementById('sav-motif-autre').value = '';
  document.getElementById('sav-probleme-text').value = '';
  document.getElementById('sav-modal').style.display = 'flex';
});

document.getElementById('sav-modal-close').addEventListener('click', () => {
  document.getElementById('sav-modal').style.display = 'none';
});

document.getElementById('sav-motif-select').addEventListener('change', (e) => {
  document.getElementById('sav-motif-autre-field').style.display = e.target.value === 'autre' ? 'block' : 'none';
});

const SAV_MOTIF_LABELS = {
  piece_defectueuse: 'Pièce défectueuse',
  panne_non_resolue: 'Panne non résolue',
  nouvelle_panne: 'Nouvelle panne'
};

function getSavMotifFinal(){
  const select = document.getElementById('sav-motif-select').value;
  if(select === 'autre'){
    return document.getElementById('sav-motif-autre').value.trim() || 'Autre';
  }
  return SAV_MOTIF_LABELS[select] || select;
}

document.getElementById('sav-choix-depot-btn').addEventListener('click', () => {
  if(!savOriginReport) return;
  const r = savOriginReport;
  const motif = getSavMotifFinal();
  const probleme = document.getElementById('sav-probleme-text').value.trim();
  if(!probleme){ showToast('Merci de décrire le problème signalé par le client', true); return; }
  document.getElementById('sav-modal').style.display = 'none';

  openDepotEdit(null);
  document.getElementById('depot-edit-nom').value = r.nom || '';
  document.getElementById('depot-edit-prenom').value = r.prenom || '';
  document.getElementById('depot-edit-adresse').value = r.adresse || '';
  document.getElementById('depot-edit-cp').value = r.cp || '';
  document.getElementById('depot-edit-ville').value = r.ville || '';
  document.getElementById('depot-edit-tel').value = r.tel || '';
  document.getElementById('depot-edit-email').value = r.email || '';
  document.getElementById('depot-edit-appareil').value = r.appareil || '';
  document.getElementById('depot-edit-description').value = `SAV — ${motif}\n\nProblème signalé par le client : ${probleme}`;

  window._depotSavParentAppId = r.app_id || r.id;
  window._depotSavRaison = motif;
  showToast('Bon de dépôt pré-rempli — motif SAV : ' + motif);
});

document.getElementById('sav-choix-rdv-btn').addEventListener('click', () => {
  if(!savOriginReport) return;
  const motif = getSavMotifFinal();
  const probleme = document.getElementById('sav-probleme-text').value.trim();
  if(!probleme){ showToast('Merci de décrire le problème signalé par le client', true); return; }
  document.getElementById('sav-modal').style.display = 'none';
  ouvrirRdvSav(savOriginReport, motif, probleme);
});

// Ouvre le formulaire de RDV prérempli, lié à l'intervention d'origine (contrôle ou pose SAV)
function ouvrirRdvSav(r, motif, probleme){

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-agenda-new').classList.add('active');
  editingRdvAppId = null;
  editingRdvOriginal = null;
  populateNewRdvAppareilOptions();

  document.getElementById('newrdv-nom').value = r.nom || '';
  document.getElementById('newrdv-prenom').value = r.prenom || '';
  document.getElementById('newrdv-adresse').value = r.adresse || '';
  document.getElementById('newrdv-adresse2').value = r.adresse2 || '';
  document.getElementById('newrdv-cp').value = r.cp || '';
  document.getElementById('newrdv-ville').value = r.ville || '';
  window._newRdvDistanceKm = null;
  document.getElementById('newrdv-distance-info').style.display = 'none';
  geocoderEtCalculerDistanceRDV(r.adresse, r.cp, r.ville);
  document.getElementById('newrdv-tel').value = r.tel || '';
  document.getElementById('newrdv-tel-interlocuteur').value = r['tel-interlocuteur'] || '';
  document.getElementById('newrdv-type-client').value = r['type-client'] || 'particulier';
  document.getElementById('newrdv-entreprise-nom').value = r['entreprise-nom'] || '';
  document.getElementById('newrdv-entreprise-siret').value = r['entreprise-siret'] || '';
  document.getElementById('newrdv-entreprise-fields').style.display = r['type-client'] === 'professionnel' ? 'block' : 'none';
  document.getElementById('newrdv-email').value = r.email || '';
  setAppareilValue(document.getElementById('newrdv-appareil'), document.getElementById('newrdv-appareil-autre'), r.appareil);
  document.getElementById('newrdv-panne').value = `SAV — ${motif}\n\nProblème signalé par le client : ${probleme}`;
  const typeSelect = document.getElementById('newrdv-type');
  if(typeSelect) typeSelect.value = 'sav';
  newrdvAppareilsSup = [];
  document.getElementById('newrdv-longue').checked = false;
  renderNewrdvAppareilsSupRows();

  window._rdvSavParentAppId = r.app_id || r.id;
  window._rdvSavRaison = motif;
  showToast('RDV pré-rempli — motif SAV : ' + motif);
}

// Tout compte-rendu SAV démarre sous garantie (la garantie reprend celle de la 1re pose) : aucune facture au client
function savGarantieParDefaut(){
  const g = document.getElementById('f-garantie');
  if(g && !g.checked){ g.checked = true; g.dispatchEvent(new Event('change')); }
}

// Rapport d'intervention SAV : ouvre directement le compte-rendu, lié à l'intervention d'origine
document.getElementById('sav-choix-rapport-btn').addEventListener('click', () => {
  if(!savOriginReport) return;
  const r = savOriginReport;
  const motif = getSavMotifFinal();
  const probleme = document.getElementById('sav-probleme-text').value.trim();
  if(!probleme){ showToast('Merci de décrire le problème signalé par le client', true); return; }
  document.getElementById('sav-modal').style.display = 'none';

  showView('form');
  resetForm();
  clearDraft();
  goToStep(1);
  const set = (id, v) => { const el = document.getElementById(id); if(el) el.value = v || ''; };
  set('f-nom', r.nom); set('f-prenom', r.prenom); set('f-adresse', r.adresse); set('f-cp', r.cp); set('f-ville', r.ville);
  set('f-tel', r.tel); set('f-email', r.email);
  set('f-type-client', r['type-client'] || r.type_client || 'particulier');
  set('f-entreprise-nom', r['entreprise-nom'] || r.entreprise_nom); set('f-entreprise-siret', r['entreprise-siret'] || r.entreprise_siret);
  setAppareilValue(document.getElementById('f-appareil'), document.getElementById('f-appareil-autre'), r.appareil);
  set('f-marque', r.marque); set('f-modele', r.modele);
  if(document.getElementById('f-serie')) set('f-serie', r.serie);
  set('f-panne', probleme);
  set('f-date', todayISO());
  // SAV = sous garantie par défaut (aucune facture au client) ; décochable si hors garantie
  const g = document.getElementById('f-garantie');
  if(g && !g.checked){ g.checked = true; g.dispatchEvent(new Event('change')); }

  // Le SAV reste un dossier à part (lié par parent_app_id) : on ne le rattache pas au dossier d'origine,
  // sinon il compterait comme un 2e appareil du même dossier.
  window._currentDossierClientId = r.client_id;
  window._creatingSavParentAppId = r.app_id || r.id;
  window._creatingSavRaison = motif;
  window._creatingSavProbleme = probleme;
  showToast('Rapport SAV pré-rempli — lié à l\'intervention d\'origine');
});

// Archivage automatique au chargement : dossier Terminé/Non_reparable, facturé et payé,
// depuis plus longtemps que le délai réglé dans Paramètres (48h par défaut)
async function autoArchiveOldReports(){
  const now = new Date();
  const delaiHeures = (_agendaConfigCache && _agendaConfigCache.archivageDelaiHeures) ?? 48;

  const eligible = r => {
    if(!['Terminée','Non_reparable'].includes(r.statut)) return false;
    if(!r['facture-creee']) return false;
    // Ne jamais archiver automatiquement tant qu'il reste de l'argent à encaisser
    if((parseFloat(r['reste-encaisser']) || 0) > 0) return false;
    // Utiliser date_termine si disponible, sinon ne pas archiver automatiquement
    if(!r.date_termine) return false;
    return true;
  };

  // Grouper par dossier : on n'archive que quand TOUS les appareils d'un même dossier
  // sont prêts, pour éviter qu'un dossier se retrouve à moitié archivé.
  const parDossier = {};
  reports.forEach(r => {
    if(r._isDraft || r.statut === 'archivé') return;
    const did = r.dossier_id || ('solo_' + (r.app_id||r.id));
    if(!parDossier[did]) parDossier[did] = [];
    parDossier[did].push(r);
  });

  const toArchive = [];
  Object.values(parDossier).forEach(rapports => {
    if(!rapports.every(eligible)) return;
    // Le compte à rebours démarre à partir du DERNIER appareil terminé (le dossier
    // n'est complet qu'à ce moment-là)
    const derniereDateTermine = rapports.reduce((max, r) => {
      const d = new Date(r.date_termine);
      return d > max ? d : max;
    }, new Date(0));
    const diffH = (now - derniereDateTermine) / (1000 * 60 * 60);
    if(diffH >= delaiHeures) toArchive.push(...rapports);
  });

  if(!toArchive.length) return;
  const dateArchivage = now.toISOString().slice(0,10);
  for(const r of toArchive){
    try{
      await sb.from(TABLE).update({ statue: 'archivé', date_archivage: dateArchivage }).eq('app_id', r.app_id || r.id);
      r.statut = 'archivé';
      r.date_archivage = dateArchivage;
    }catch(e){ console.error('Erreur auto-archive :', e); }
  }
  if(toArchive.length) renderList();
}

// Classe un devis "sans suite" (expiré) : met à jour le devis, puis nettoie le dossier lié
// (pièce exclue du montant facturé, paiement soldé, statut terminé). Utilisé par le
// classement automatique à 30 jours ET par le bouton manuel.
async function classerDevisSansSuite(devisAppId, rapportAppId, motif, statutClient){
  statutClient = statutClient || 'expire';
  const dateJour = new Date().toISOString().slice(0,10);
  const { error } = await sb.from('devis').update({
    statut_client: statutClient,
    motif_refus: motif,
    date_reponse_client: dateJour,
    reponse_vue: true
  }).eq('app_id', devisAppId);
  if(error) throw error;

  const dv = devisLight.find(x => x.app_id === devisAppId);
  if(dv){ dv.statut_client = statutClient; dv.motif_refus = motif; dv.date_reponse_client = dateJour; }

  const r = rapportAppId ? reports.find(x => !x._isDraft && (x.id === rapportAppId || x.app_id === rapportAppId)) : null;
  if(r){
    exclurePiecesCommandeesDuDevis(r, motif, { retirerDeplacement: true });
    if((parseFloat(r['reste-encaisser']) || 0) <= 0 && r['paiement-statut'] !== 'Gratuit'){
      r['paiement-statut'] = 'Paye_total';
    }
    if(r.statut === 'Attente_piece' || r.statut === 'En_devis'){
      r.statut = 'Terminée';
      if(!r.date_termine) r.date_termine = dateJour;
    }
    await saveReportToSupabase(r);
  }
}

// Devis sans réponse du client depuis plus de 30 jours : on classe le dossier tout seul
// plutôt que de le laisser traîner indéfiniment en "attente paiement"/impayé.
async function autoClasserDevisExpires(){
  let devisEnAttente;
  try{
    const { data, error } = await sb.from('devis')
      .select('app_id,rapport_app_id,statut_client,date_emission')
      .eq('statut_client', 'en_attente');
    if(error) throw error;
    devisEnAttente = data || [];
  }catch(e){ console.error('Erreur vérification devis expirés :', e); return; }

  const maintenant = Date.now();
  const expires = devisEnAttente.filter(d => {
    if(!d.date_emission) return false;
    return (maintenant - new Date(d.date_emission).getTime()) / 86400000 > 30;
  });
  if(!expires.length) return;

  const motif = 'Devis non répondu par le client après 30 jours — classé automatiquement';
  const dateJour = new Date().toISOString().slice(0,10);
  let uneModif = false;

  for(const d of expires){
    // Dossier assurance : l'assureur peut mettre longtemps à répondre, on ne classe jamais tout seul
    const rAss = reports.find(x => !x._isDraft && (x.id === d.rapport_app_id || x.app_id === d.rapport_app_id));
    if(rAss && rAss['dossier-assurance']) continue;
    try{
      await classerDevisSansSuite(d.app_id, d.rapport_app_id, motif);
      uneModif = true;
    }catch(e){ console.error('Erreur classement auto devis expiré :', e); }
  }

  if(uneModif) renderList();
}

// ==================== NOTIFICATIONS RÉPONSES DEVIS ====================
// Quand un client accepte/refuse un devis (lien dans l'email), on prévient dans l'appli
// tant que la réponse n'a pas été marquée comme "vue".
let _reponsesDevisAffichees = new Set();
async function verifierReponsesDevis(){
  synchroStatutsEnDevis();
  try{
    const { data, error } = await sb.from('devis')
      .select('app_id,numero,client_id,rapport_app_id,client_nom,client_prenom,montant_total,statut_client,motif_refus,date_reponse_client')
      .in('statut_client', ['accepte','refuse'])
      .eq('reponse_vue', false)
      .order('date_reponse_client', { ascending: false });
    if(error) throw error;
    const nonVues = data || [];
    if(!nonVues.length){ majBadgeReponsesDevis(0); return; }
    majBadgeReponsesDevis(nonVues.length);
    const nouvelles = nonVues.filter(d => !_reponsesDevisAffichees.has(d.app_id));
    if(!nouvelles.length) return;
    nonVues.forEach(d => _reponsesDevisAffichees.add(d.app_id));
    afficherReponsesDevis(nonVues);
  }catch(e){
    console.error('Erreur vérification réponses devis :', e);
  }
}

function majBadgeReponsesDevis(n){
  const tab = document.getElementById('tab-clients');
  if(!tab) return;
  let b = document.getElementById('devis-reponses-badge');
  if(!n){ if(b) b.remove(); return; }
  if(!b){
    b = document.createElement('span');
    b.id = 'devis-reponses-badge';
    b.style.cssText = 'display:inline-flex;align-items:center;justify-content:center;min-width:18px;height:18px;padding:0 5px;margin-left:6px;border-radius:9px;background:#e0584f;color:#fff;font-size:0.7rem;font-weight:700;';
    tab.appendChild(b);
  }
  b.textContent = n > 9 ? '9+' : String(n);
}

function afficherReponsesDevis(liste){
  let modal = document.getElementById('devis-reponses-modal');
  if(!modal){
    modal = document.createElement('div');
    modal.id = 'devis-reponses-modal';
    modal.style.cssText = 'position:fixed;inset:0;background:rgba(0,0,0,0.7);z-index:10050;display:flex;align-items:center;justify-content:center;padding:1.2rem;';
    document.body.appendChild(modal);
  }
  modal.style.display = 'flex';
  modal.innerHTML = `<div style="background:var(--card-bg);border-radius:16px;padding:1.5rem;max-width:420px;width:100%;max-height:85vh;overflow-y:auto;box-shadow:0 8px 32px rgba(0,0,0,0.5);">
    <h3 style="margin:0 0 0.8rem;">Réponse${liste.length>1?'s':''} à vos devis</h3>
    ${liste.map(d => {
      const ok = d.statut_client === 'accepte';
      const nom = `${d.client_prenom||''} ${d.client_nom||''}`.trim() || 'Un client';
      return `<div class="devis-reponse-item" data-app-id="${escapeHtml(d.app_id)}" style="cursor:pointer;padding:0.7rem 0.8rem;margin-bottom:0.5rem;border-radius:10px;border:1px solid ${ok ? '#3fbf6f' : '#e05252'};background:${ok ? 'rgba(63,191,111,0.1)' : 'rgba(224,82,82,0.1)'};">
        <div style="font-weight:600;color:${ok ? '#3fbf6f' : '#e05252'};">${ok ? 'Devis accepté' : 'Devis refusé'} — ${escapeHtml(nom)}</div>
        <div style="font-size:0.82rem;color:var(--text-muted);margin-top:0.2rem;">n° ${escapeHtml(d.numero||'')}${d.montant_total ? ' · ' + parseFloat(d.montant_total).toFixed(2) + ' €' : ''}</div>
        ${!ok && d.motif_refus ? `<div style="font-size:0.82rem;margin-top:0.3rem;">Motif : ${escapeHtml(d.motif_refus)}</div>` : ''}
      </div>`;
    }).join('')}
    <div style="display:flex;gap:0.6rem;margin-top:1rem;">
      <button class="btn btn-outline" id="devis-reponses-plus-tard" style="flex:1;">Plus tard</button>
      <button class="btn btn-primary" id="devis-reponses-vu" style="flex:1;">Marquer comme vu</button>
    </div>
  </div>`;
  document.getElementById('devis-reponses-plus-tard').onclick = () => { modal.style.display = 'none'; };
  document.getElementById('devis-reponses-vu').onclick = async () => {
    const ids = liste.map(d => d.app_id);
    modal.style.display = 'none';
    try{
      await sb.from('devis').update({ reponse_vue: true }).in('app_id', ids);
    }catch(e){ console.error('Erreur marquage réponses vues :', e); }
    ids.forEach(id => _reponsesDevisAffichees.delete(id));
    majBadgeReponsesDevis(0);
    verifierReponsesDevis();
  };
  modal.querySelectorAll('.devis-reponse-item').forEach(item => {
    item.addEventListener('click', async () => {
      const d = liste.find(x => x.app_id === item.dataset.appId);
      if(!d) return;
      modal.style.display = 'none';
      if(d.client_id){
        if(!allClients.length) await loadClients();
        showClientDetail(d.client_id);
      } else if(d.rapport_app_id){
        const r = reports.find(x => x.id === d.rapport_app_id || x.app_id === d.rapport_app_id);
        if(r){ showView('detail'); showDetail(r); }
      }
    });
  });
  if(typeof showToast === 'function') showToast('' + liste.length + ' réponse' + (liste.length>1?'s':'') + ' à vos devis');
}

// ==================== BOUTON RDV POSE PIÈCE ====================
document.getElementById('detail-rdv-pose-btn').addEventListener('click', () => {
  if(!currentDetailReport) return;
  const r = currentDetailReport;
  editingRdvAppId = null;
  editingRdvOriginal = null;
  populateNewRdvAppareilOptions();

  // Pré-remplir les champs client depuis le CR
  ['date','prenom','nom','adresse','cp','ville','tel','tel-interlocuteur','email','panne','note'].forEach(id => {
    const el = document.getElementById('newrdv-' + id);
    if(el) el.value = '';
  });
  document.getElementById('newrdv-date').value = todayISO();
  document.getElementById('newrdv-creneau').value = 'apresmidi';
  document.getElementById('newrdv-type').value = 'pose_piece';
  newrdvAppareilsSup = [];
  document.getElementById('newrdv-longue').checked = false;
  renderNewrdvAppareilsSupRows();
  document.getElementById('newrdv-prenom').value = r.prenom || '';
  document.getElementById('newrdv-nom').value = r.nom || '';
  document.getElementById('newrdv-adresse').value = r.adresse || '';
  document.getElementById('newrdv-adresse2').value = r.adresse2 || '';
  document.getElementById('newrdv-cp').value = r.cp || '';
  document.getElementById('newrdv-ville').value = r.ville || '';
  window._newRdvDistanceKm = null;
  document.getElementById('newrdv-distance-info').style.display = 'none';
  geocoderEtCalculerDistanceRDV(r.adresse, r.cp, r.ville);
  document.getElementById('newrdv-tel').value = r.tel || '';
  document.getElementById('newrdv-tel-interlocuteur').value = r['tel-interlocuteur'] || '';
  document.getElementById('newrdv-type-client').value = r['type-client'] || 'particulier';
  document.getElementById('newrdv-entreprise-nom').value = r['entreprise-nom'] || '';
  document.getElementById('newrdv-entreprise-siret').value = r['entreprise-siret'] || '';
  document.getElementById('newrdv-entreprise-fields').style.display = r['type-client'] === 'professionnel' ? 'block' : 'none';
  document.getElementById('newrdv-email').value = r.email || '';
  setAppareilValue(document.getElementById('newrdv-appareil'), document.getElementById('newrdv-appareil-autre'), r.appareil);
  document.getElementById('newrdv-panne').value = r.panne || '';
  document.getElementById('newrdv-note').value = `Référence dossier : ${r.ref||''}. Pose pièce.[[cr:${r.id}]]`;
  window._newRdvLinkedReportId = r.id;

  document.querySelector('#view-agenda-new h2').textContent = 'RDV Pose pièce';
  document.getElementById('newrdv-save-btn').textContent = 'Enregistrer le rendez-vous';

  document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
  document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
  document.getElementById('view-agenda-new').classList.add('active');
  showToast('Infos client pré-remplies');
});

// Afficher le bouton RDV pose pièce dans le détail CR
const _origShowDetail = typeof showDetail !== 'undefined' ? showDetail : null;
// Patch via l'event du bouton "detail-pose-piece-btn" — on accroche sur showDetail via override
// On surcharge renderAgendaList pour afficher la séparation matin/AM et les jours bloqués

// ==================== MODULE CLIENTS ====================
const CLIENTS_TABLE = 'clients';
let allClients = []; // cache local
let editingClientId = null; // app_id en cours d'édition

// --- Helpers ---
function clientDisplayName(c){ return `${c.prenom||''} ${c.nom||''}`.trim() || '—'; }

// --- RDV annulés par client ---
let rdvAnnulesCache = [];
async function chargerRdvAnnules(){
  try{
    const { data, error } = await sb.from(RDV_TABLE).select('app_id,date,client_id,tel,email,motif_annulation').eq('statut','annule').order('date',{ascending:false});
    if(error) throw error;
    rdvAnnulesCache = data || [];
  }catch(e){ console.error('Erreur chargement RDV annulés :', e); }
  return rdvAnnulesCache;
}
function rdvAnnulesDuClient(c){
  return rdvAnnulesCache.filter(r => r.client_id === c.app_id || (c.tel && r.tel === c.tel) || (c.email && r.email === c.email));
}

// --- Motif de la pastille rouge (client "banni") ---
function openClientMotifModal(client, appId){
  const modal = document.getElementById('client-motif-modal');
  if(!modal) return;
  document.getElementById('client-motif-text').value = client.motif_couleur || '';
  modal.dataset.clientAppId = appId;
  modal.style.display = 'flex';
}
document.getElementById('client-motif-cancel-btn')?.addEventListener('click', () => {
  document.getElementById('client-motif-modal').style.display = 'none';
});
document.getElementById('client-motif-confirm-btn')?.addEventListener('click', async () => {
  const modal = document.getElementById('client-motif-modal');
  const appId = modal.dataset.clientAppId;
  const motif = document.getElementById('client-motif-text').value.trim();
  if(!motif){ showToast('Merci d\'indiquer un motif', true); return; }
  const c = allClients.find(x => x.app_id === appId);
  if(!c) return;
  try{
    const { error } = await sb.from(CLIENTS_TABLE).update({ couleur: 'rouge', motif_couleur: motif }).eq('app_id', appId);
    if(error) throw error;
    c.couleur = 'rouge';
    c.motif_couleur = motif;
    modal.style.display = 'none';
    showToast('Motif enregistré');
    showClientDetail(appId);
  }catch(e){
    console.error('Erreur enregistrement motif client :', e);
    showToast('Erreur lors de l\'enregistrement', true);
  }
});

// --- Chargement ---
async function loadClients(){
  try{
    const { data, error } = await sb.from(CLIENTS_TABLE).select('*').order('nom', { ascending: true });
    if(error) throw error;
    allClients = data || [];
    return allClients;
  }catch(e){ console.error('Erreur chargement clients :', e); return []; }
}

// --- Rendu liste ---
function renderClientsList(filter){
  const el = document.getElementById('clients-list');
  if(!el) return;
  const countEl = document.getElementById('clients-total-count');
  if(countEl) countEl.textContent = `(${allClients.length})`;
  const q = (filter||'').trim().toLowerCase();
  const list = q
    ? allClients.filter(c =>
        (c.nom||'').toLowerCase().includes(q) ||
        (c.prenom||'').toLowerCase().includes(q) ||
        (c.tel||'').includes(q) || (c.tel_interlocuteur||'').includes(q) ||
        (c.email||'').toLowerCase().includes(q))
    : allClients;
  if(!list.length){
    el.innerHTML = '<div class="empty">' + (q ? 'Aucun client trouvé' : 'Aucun client') + '</div>';
    return;
  }
  el.innerHTML = list.map(c => {
    const couleurs = { vert:'#4ade80', orange:'#f5a623', rouge:'#e05252' };
    const nbAnnules = rdvAnnulesDuClient(c).length;
    const dot = couleurs[c.couleur] ? `<span style="display:inline-block;width:10px;height:10px;border-radius:50%;background:${couleurs[c.couleur]};margin-right:0.4rem;flex-shrink:0;"></span>` : '';
    return `
    <div class="list-item" data-client-id="${escapeHtml(c.app_id)}" style="cursor:pointer;">
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <strong style="display:flex;align-items:center;">${dot}${escapeHtml(clientDisplayName(c))}</strong>
        <span style="font-size:0.82rem;color:var(--text-muted);">${nbAnnules ? `<span style="color:#e0584f;margin-right:0.5rem;">${nbAnnules} annulé${nbAnnules>1?'s':''}</span>` : ''}${escapeHtml(c.ville||'')}</span>
      </div>
      <div style="font-size:0.85rem;color:var(--text-muted);margin-top:0.2rem;">
        ${(c.tel || c.tel_interlocuteur) ? '' + [c.tel, c.tel_interlocuteur ? c.tel_interlocuteur + ' (interlocuteur)' : ''].filter(Boolean).map(escapeHtml).join(' · ') : ''}${(c.tel || c.tel_interlocuteur) && c.email ? ' · ' : ''}${c.email ? escapeHtml(c.email) : ''}
      </div>
    </div>`;
  }).join('');
  el.querySelectorAll('.list-item').forEach(item => {
    item.addEventListener('click', () => showClientDetail(item.dataset.clientId));
  });
}

// --- Fiche client ---
async function showClientDetail(appId){
  const c = allClients.find(x => x.app_id === appId);
  if(!c) return;
  showView('client-detail');

  const content = document.getElementById('client-detail-content');
  content.innerHTML = `
    <h2 style="margin:0 0 0.8rem;">${escapeHtml(clientDisplayName(c))}</h2>
    <div style="display:flex;gap:0.5rem;margin-bottom:1rem;">
      <button class="client-couleur-btn" data-couleur="vert" style="flex:1;padding:0.5rem;border-radius:8px;border:2px solid ${c.couleur==='vert'?'#4ade80':'transparent'};background:rgba(74,222,128,0.15);color:#4ade80;font-size:0.82rem;cursor:pointer;">Vert</button>
      <button class="client-couleur-btn" data-couleur="orange" style="flex:1;padding:0.5rem;border-radius:8px;border:2px solid ${c.couleur==='orange'?'#f5a623':'transparent'};background:rgba(245,166,35,0.15);color:#f5a623;font-size:0.82rem;cursor:pointer;">Orange</button>
      <button class="client-couleur-btn" data-couleur="rouge" style="flex:1;padding:0.5rem;border-radius:8px;border:2px solid ${c.couleur==='rouge'?'#e05252':'transparent'};background:rgba(224,82,82,0.15);color:#e05252;font-size:0.82rem;cursor:pointer;">Rouge</button>
    </div>
    ${c.couleur === 'rouge' ? `<button class="btn btn-outline" id="client-voir-motif-btn" style="width:100%;margin-bottom:1rem;font-size:0.82rem;">Voir le motif</button>` : ''}
    <div id="client-rdv-annules"></div>
    <div class="detail-rows">
      ${true ? `<div class="detail-row"><span>Téléphone</span><span id="client-tel-cell">${blocTelephones(c.tel, c.tel_interlocuteur)}</span></div>` : ''}
      ${c.email  ? `<div class="detail-row"><span>Email</span><span><a href="mailto:${escapeHtml(c.email)}" style="color:var(--blue);">${escapeHtml(c.email)}</a></span></div>` : ''}
      ${c.adresse? `<div class="detail-row"><span>Adresse</span><span>${escapeHtml(c.adresse)}, ${escapeHtml(c.cp||'')} ${escapeHtml(c.ville||'')}</span></div>` : ''}
      ${c.note   ? `<div class="detail-row"><span>Note</span><span>${escapeHtml(c.note)}</span></div>` : ''}
    </div>

    <div class="detail-section" style="margin-top:1.2rem;">
      <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:0.6rem;">
        <h3 style="margin:0;">Devis</h3>
        <button class="btn btn-primary" id="client-nouveau-devis-btn" style="font-size:0.82rem;padding:0.4rem 0.8rem;">+ Créer un devis</button>
      </div>
      <div id="client-devis-list"></div>
    </div>`;

  document.getElementById('client-voir-motif-btn')?.addEventListener('click', () => openClientMotifModal(c, appId));

  chargerRdvAnnules().then(() => {
    const box = document.getElementById('client-rdv-annules');
    if(!box) return;
    const annules = rdvAnnulesDuClient(c);
    if(!annules.length){ box.innerHTML = '<div style="font-size:0.85rem;color:var(--text-muted);margin-bottom:0.8rem;">RDV annulés : 0</div>'; return; }
    box.innerHTML = `<div style="margin-bottom:0.8rem;padding:0.6rem 0.8rem;border-radius:10px;background:rgba(224,88,79,0.1);border:1px solid rgba(224,88,79,0.4);">
      <div style="font-weight:600;color:#e0584f;font-size:0.88rem;">RDV annulés : ${annules.length}</div>
      ${annules.map(r => `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:0.2rem;">${r.date ? dateFrLong(r.date) : ''}${r.motif_annulation ? ' — ' + escapeHtml(r.motif_annulation) : ''}</div>`).join('')}
    </div>`;
  });

  content.querySelectorAll('.client-couleur-btn').forEach(btn => {
    btn.addEventListener('click', async () => {
      const couleurClic = btn.dataset.couleur;
      // On retire la couleur si on reclique sur celle déjà active
      if(c.couleur === couleurClic){
        try{
          const { error } = await sb.from(CLIENTS_TABLE).update({ couleur: null, motif_couleur: null }).eq('app_id', c.app_id);
          if(error) throw error;
          c.couleur = null;
          c.motif_couleur = null;
          showToast('Couleur retirée');
          showClientDetail(appId);
        }catch(e){
          console.error('Erreur mise à jour couleur client :', e);
          showToast('Erreur lors de la mise à jour', true);
        }
        return;
      }
      // Passer en rouge demande systématiquement un motif
      if(couleurClic === 'rouge'){
        openClientMotifModal(c, appId);
        return;
      }
      try{
        const { error } = await sb.from(CLIENTS_TABLE).update({ couleur: couleurClic, motif_couleur: null }).eq('app_id', c.app_id);
        if(error) throw error;
        c.couleur = couleurClic;
        c.motif_couleur = null;
        showToast('Couleur mise à jour');
        showClientDetail(appId);
      }catch(e){
        console.error('Erreur mise à jour couleur client :', e);
        showToast('Erreur lors de la mise à jour', true);
      }
    });
  });

  // Interventions liées : priorité au client_id exact ; le repli par tel/email
  // ne s'applique qu'aux anciennes interventions sans client_id, et seulement
  // si le tel/email n'est pas vide (sinon deux clients sans tel se mélangent).
  const interList = document.getElementById('client-interventions-list');
  const linked = reports.filter(r => {
    if(r.client_id) return r.client_id === appId;
    return (!!c.tel && r.tel === c.tel) || (!!c.email && r.email === c.email);
  });
  linked.sort((a,b) => (b.date||'').localeCompare(a.date||''));
  // Numéros : fiche client + ceux saisis sur ses comptes-rendus et rendez-vous (l'interlocuteur n'est pas toujours remonté sur la fiche)
  {
    const cle = n => String(n).replace(/\D/g, '');
    const vus = new Set(), principaux = [], inter = [];
    const ajoute = (liste, v) => String(v || '').split(/[\/;,\n]|\s+et\s+|\s+ou\s+/i).map(x => x.trim()).filter(x => cle(x).length >= 6)
      .forEach(x => { if(!vus.has(cle(x))){ vus.add(cle(x)); liste.push(x); } });
    ajoute(principaux, c.tel);
    ajoute(inter, c.tel_interlocuteur);
    const rdvsClient = (agendaRdvs || []).filter(x => x.client_id ? x.client_id === appId : ((!!c.tel && x.tel === c.tel) || (!!c.email && x.email === c.email)));
    linked.forEach(r => { ajoute(principaux, r.tel); ajoute(inter, r['tel-interlocuteur']); });
    rdvsClient.forEach(x => { ajoute(principaux, x.tel); ajoute(inter, x.tel_interlocuteur); });
    const cell = document.getElementById('client-tel-cell');
    if(cell) cell.innerHTML = (principaux.length || inter.length) ? blocTelephones(principaux.join(' / '), inter.join(' / ')) : '—';
  }
  if(!linked.length){
    interList.innerHTML = '<div class="empty">Aucune intervention</div>';
  } else {
    interList.innerHTML = linked.map(r => {
      const dateFmt = r.date ? new Date(r.date).toLocaleDateString('fr-FR') : '';
      const archiveDateFmt = r.statut === 'archivé' && r.date_archivage
        ? ` · archivé le ${new Date(r.date_archivage).toLocaleDateString('fr-FR')}` : '';
      let badgeColor = '', badgeLabel = r.statut || '';
      if(r.statut === 'Terminée')     { badgeColor = 'green'; badgeLabel = 'Terminé'; }
      if(r.statut === 'Non_reparable'){ badgeColor = 'red';   badgeLabel = 'Irréparable'; }
      if(r.statut === 'archivé')      { badgeLabel = 'Archivé'; }
      if(r.statut === 'En cours')     { badgeColor = 'orange'; badgeLabel = 'En cours'; }
      if(r.statut === 'Attente_piece'){ badgeColor = 'orange'; badgeLabel = 'En attente'; }
      if(r.statut === 'En_devis')     { badgeColor = ''; badgeLabel = 'En devis'; }
      const savBadge = r.is_sav ? '<span class="badge red" style="font-size:0.7rem;margin-left:4px;">SAV</span>' : '';
      const rouvrirBtn = r.statut === 'archivé'
        ? `<button class="btn btn-outline rouvrir-sav-btn" data-id="${escapeHtml(r.app_id||r.id)}" style="font-size:0.75rem;padding:0.2rem 0.5rem;border-color:#e0584f;color:#e0584f;margin-top:0.3rem;">Rouvrir en SAV</button>`
        : '';
      return `<div class="list-item" data-report-id="${escapeHtml(r.app_id||r.id)}" style="cursor:pointer;">
        <div style="display:flex;justify-content:space-between;align-items:flex-start;">
          <strong>${escapeHtml(r.appareil||'Appareil')}</strong>
          <div style="display:flex;gap:4px;align-items:center;"><span class="badge ${badgeColor}">${badgeLabel}</span>${savBadge}</div>
        </div>
        <div style="font-size:0.82rem;color:var(--text-muted);margin-top:0.15rem;">${dateFmt}${archiveDateFmt}</div>
        <div style="font-size:0.82rem;color:var(--text-muted);">${escapeHtml(r.panne||'')}</div>
        ${rouvrirBtn}
      </div>`;
    }).join('');
    interList.querySelectorAll('.list-item').forEach(item => {
      item.addEventListener('click', (e) => {
        if(e.target.closest('.rouvrir-sav-btn')) return;
        const r = reports.find(x => (x.app_id||x.id) == item.dataset.reportId);
        if(r){ showView('detail'); showDetail(r); }
      });
    });
    interList.querySelectorAll('.rouvrir-sav-btn').forEach(btn => {
      btn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const r = reports.find(x => (x.app_id||x.id) == btn.dataset.id);
        if(!r) return;
        await rouvrirSAV(r);
      });
    });
  }

  document.getElementById('client-detail-edit-btn').onclick = () => openClientForm(appId);
  document.getElementById('client-detail-delete-btn').onclick = () => deleteClient(appId);

  document.getElementById('client-nouveau-devis-btn').onclick = () => ouvrirDevisPourClient(c);
  await renderClientDevisList(c);
}

const DEVIS_STATUT_INFO = {
  en_attente: { label: 'En attente', couleur: '#f5a623' },
  accepte:    { label: 'Accepté', couleur: '#3fbf6f' },
  refuse:     { label: 'Refusé', couleur: '#e05252' },
  expire:     { label: 'Expiré (non répondu)', couleur: '#8a97a8' }
};

async function renderClientDevisList(c){
  const container = document.getElementById('client-devis-list');
  container.innerHTML = '<div class="empty">Chargement…</div>';
  try{
    const { data, error } = await sb.from('devis').select('*').eq('client_id', c.app_id).order('created_at', { ascending: false });
    if(error) throw error;
    const liste = data || [];
    if(!liste.length){
      container.innerHTML = '<div class="empty">Aucun devis pour ce client.</div>';
      return;
    }
    container.innerHTML = liste.map(d => {
      const info = DEVIS_STATUT_INFO[d.statut_client] || DEVIS_STATUT_INFO.en_attente;
      return `
      <div class="list-item" style="margin-bottom:0.5rem;">
        <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
          <div>
            <strong>Devis ${escapeHtml(d.numero||'')}</strong>
            <div style="font-size:0.82rem;color:var(--text-muted);">${d.montant_total ? parseFloat(d.montant_total).toFixed(2)+' €' : ''} · ${d.date_emission ? dateFrLong(d.date_emission) : ''}</div>
            ${(d.statut_client === 'refuse' || d.statut_client === 'expire') && d.motif_refus ? `<div style="font-size:0.8rem;color:var(--text-muted);margin-top:0.2rem;">Motif : ${escapeHtml(d.motif_refus)}</div>` : ''}
          </div>
          <span class="badge" style="background:${info.couleur}22;color:${info.couleur};border:1px solid ${info.couleur};font-size:0.75rem;white-space:nowrap;">${info.label}</span>
        </div>
        <div style="display:flex;gap:0.5rem;flex-wrap:wrap;margin-top:0.6rem;">
          <button class="btn btn-outline client-devis-voir-btn" data-app-id="${escapeHtml(d.app_id)}" style="font-size:0.78rem;padding:0.3rem 0.7rem;">Voir le PDF</button>
          <button class="btn btn-outline client-devis-envoyer-btn" data-app-id="${escapeHtml(d.app_id)}" style="font-size:0.78rem;padding:0.3rem 0.7rem;${d.statut==='envoye'?'color:var(--green,#3fbf6f);border-color:var(--green,#3fbf6f);':''}">${d.statut==='envoye'?'Envoyé':'Envoyer'}</button>
          ${(d.statut_client !== 'refuse' && d.statut_client !== 'expire') ? `<button class="btn btn-outline client-devis-stock-btn" data-app-id="${escapeHtml(d.app_id)}" style="font-size:0.78rem;padding:0.3rem 0.7rem;">Pièces → stock</button>` : ''}
          ${(!d.statut_client || d.statut_client === 'en_attente') ? `<button class="btn btn-outline client-devis-accepte-btn" data-app-id="${escapeHtml(d.app_id)}" style="font-size:0.78rem;padding:0.3rem 0.7rem;color:var(--green,#3fbf6f);border-color:var(--green,#3fbf6f);">Marquer accepté</button>` : ''}
          ${(!d.statut_client || d.statut_client === 'en_attente') ? `<button class="btn btn-outline client-devis-refuse-btn" data-app-id="${escapeHtml(d.app_id)}" style="font-size:0.78rem;padding:0.3rem 0.7rem;color:var(--red,#e5534b);border-color:var(--red,#e5534b);">Marquer refusé</button>` : ''}
          ${(!d.statut_client || d.statut_client === 'en_attente') ? `<button class="btn btn-outline client-devis-sanssuite-btn" data-app-id="${escapeHtml(d.app_id)}" style="font-size:0.78rem;padding:0.3rem 0.7rem;color:#8a97a8;border-color:#8a97a8;">Classer sans suite</button>` : ''}
          ${d.statut_client === 'accepte' ? (
            d.facture_app_id
              ? `<span class="btn btn-outline" style="font-size:0.78rem;padding:0.3rem 0.7rem;color:var(--green,#3fbf6f);border-color:var(--green,#3fbf6f);">Déjà transformé en facture</span>`
              : `<button class="btn btn-primary client-devis-transformer-btn" data-app-id="${escapeHtml(d.app_id)}" style="font-size:0.78rem;padding:0.3rem 0.7rem;">Transformer en facture</button>`
          ) : ''}
        </div>
      </div>`;
    }).join('');

    container.querySelectorAll('.client-devis-voir-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        const d = liste.find(x => x.app_id === btn.dataset.appId);
        if(d) telechargerPdfBase64(d.pdf_base64, `devis-${d.numero}.pdf`);
      });
    });
    container.querySelectorAll('.client-devis-envoyer-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const d = liste.find(x => x.app_id === btn.dataset.appId);
        if(!d) return;
        btn.disabled = true;
        btn.textContent = 'Envoi…';
        const ok = await envoyerDevisClient(d, c);
        btn.disabled = false;
        if(ok){
          btn.textContent = 'Envoyé';
          btn.style.color = 'var(--green,#3fbf6f)';
          btn.style.borderColor = 'var(--green,#3fbf6f)';
        } else {
          btn.textContent = 'Envoyer';
        }
      });
    });
    container.querySelectorAll('.client-devis-accepte-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const d = liste.find(x => x.app_id === btn.dataset.appId);
        if(!d) return;
        if(!confirm(`Marquer le devis ${d.numero} comme accepté par le client (ex : accord donné par téléphone) ?`)) return;
        btn.disabled = true;
        try{
          const dateJour = new Date().toISOString().slice(0,10);
          const { error } = await sb.from('devis').update({ statut_client: 'accepte', date_reponse_client: dateJour, reponse_vue: true }).eq('app_id', d.app_id);
          if(error) throw error;
          const dv = devisLight.find(x => x.app_id === d.app_id);
          if(dv){ dv.statut_client = 'accepte'; dv.date_reponse_client = dateJour; }
          synchroStatutsEnDevis();
          showToast('Devis marqué comme accepté');
          await renderClientDevisList(c);
        }catch(e){
          console.error('Erreur marquage devis accepté :', e);
          showToast('Échec de la mise à jour', true);
          btn.disabled = false;
        }
      });
    });
    container.querySelectorAll('.client-devis-refuse-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const d = liste.find(x => x.app_id === btn.dataset.appId);
        if(!d) return;
        const saisie = prompt(`Devis ${d.numero} refusé par le client (ex : refus par téléphone).\nMotif (facultatif) :`, '');
        if(saisie === null) return;
        const motif = 'Refusé par le client' + (saisie.trim() ? ' — ' + saisie.trim() : ' (saisi manuellement)');
        if(!confirm('Confirmer le refus ? Si un dossier y est lié, les pièces et le déplacement seront retirés du montant facturé et le dossier classé (ce qui a déjà été encaissé est conservé).')) return;
        btn.disabled = true;
        try{
          await classerDevisSansSuite(d.app_id, d.rapport_app_id, motif, 'refuse');
          showToast('Devis marqué comme refusé');
          await renderClientDevisList(c);
        }catch(e){
          console.error('Erreur marquage devis refusé :', e);
          showToast('Échec de la mise à jour', true);
          btn.disabled = false;
        }
      });
    });
    // Pièces du devis -> stock pièces (commandées), sans ressaisie du nom, de la référence ni du prix
    container.querySelectorAll('.client-devis-stock-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        btn.disabled = true;
        const ancienLabel = btn.textContent;
        try{ await ajouterPiecesDevisAuStock(btn.dataset.appId); }
        finally{ btn.disabled = false; btn.textContent = ancienLabel; }
      });
    });
    container.querySelectorAll('.client-devis-sanssuite-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const d = liste.find(x => x.app_id === btn.dataset.appId);
        if(!d) return;
        if(!confirm(`Classer le devis ${d.numero} sans suite ? Si un dossier y est lié, la pièce sera exclue du montant facturé et le dossier classé (ce qui a déjà été encaissé est conservé).`)) return;
        btn.disabled = true;
        try{
          await classerDevisSansSuite(d.app_id, d.rapport_app_id, 'Sans suite — classé manuellement');
          showToast('Devis classé sans suite');
          await renderClientDevisList(c);
        }catch(e){
          console.error('Erreur classement devis sans suite :', e);
          showToast('Échec du classement', true);
          btn.disabled = false;
        }
      });
    });
    container.querySelectorAll('.client-devis-transformer-btn').forEach(btn => {
      btn.addEventListener('click', async () => {
        const d = liste.find(x => x.app_id === btn.dataset.appId);
        if(d) await transformerDevisEnFacture(d, c);
      });
    });
  }catch(e){
    console.error('Erreur chargement devis client :', e);
    container.innerHTML = '<div class="empty">Erreur de chargement.</div>';
  }
}

function telechargerPdfBase64(base64, filename){
  if(!base64) return;
  const link = document.createElement('a');
  link.href = 'data:application/pdf;base64,' + base64;
  link.download = filename;
  link.click();
}

async function envoyerDevisClient(d, c){
  if(!c.email){ showToast('Email du client manquant — complétez sa fiche', true); return false; }
  showToast('Envoi en cours…');
  try{
    const { error } = await sb.functions.invoke('send-devis', {
      body: {
        email: c.email,
        nom: c.nom,
        prenom: c.prenom,
        numero: d.numero,
        montant: d.montant_total,
        pdf_base64: d.pdf_base64,
        token: d.token
      }
    });
    if(error) throw error;
    await sb.from('devis').update({ statut: 'envoye' }).eq('app_id', d.app_id);
    d.statut = 'envoye';
    showToast('Devis envoyé au client par email');
    return true;
  }catch(e){
    console.error('Erreur envoi devis client :', e);
    showToast('Échec de l\'envoi du devis', true);
    return false;
  }
}

async function transformerDevisEnFacture(d, c){
  if(!confirm(`Transformer le devis ${d.numero} en facture ? Une nouvelle facture sera créée avec les mêmes lignes.`)) return;
  try{
    let lignes;
    try{ lignes = JSON.parse(d.lignes); }catch(e){ lignes = []; }
    if(!lignes.length){ showToast('Ce devis n\'a aucune ligne exploitable', true); return; }

    const montantTotal = lignes.reduce((s,l) => s + (parseFloat(l.total) || 0), 0);
    const dateEmission = todayISO();
    const { annee, sequence, numero } = await getNextFactureNumero();
    const factureAppId = 'fact_' + Date.now();

    const donneesPourPdf = { nom: c.nom, prenom: c.prenom, adresse: c.adresse, cp: c.cp, ville: c.ville, 'type-client': c.type_client, 'entreprise-nom': c.entreprise_nom, 'entreprise-siret': c.entreprise_siret };
    const doc = generateFacturePdf(donneesPourPdf, numero, lignes, montantTotal, dateEmission, null);
    const pdfBase64 = doc.output('datauristring').split(',')[1];

    const { error } = await sb.from('factures').insert({
      app_id: factureAppId, numero, annee, sequence,
      date_emission: dateEmission, date_prestation: dateEmission,
      client_id: c.app_id,
      client_nom: c.nom || '', client_prenom: c.prenom || '',
      client_adresse: c.adresse || '', client_cp: c.cp || '', client_ville: c.ville || '',
      lignes: JSON.stringify(lignes), montant_total: montantTotal,
      pdf_base64: pdfBase64
    });
    if(error) throw error;

    await sb.from('devis').update({ facture_app_id: factureAppId }).eq('app_id', d.app_id);

    showToast(`Facture ${numero} créée à partir du devis`);
    telechargerPdfBase64(pdfBase64, `facture-${numero}.pdf`);
    await renderClientDevisList(c);
  }catch(e){
    console.error('Erreur transformation devis en facture :', e);
    showToast('Échec de la transformation en facture', true);
  }
}

// --- Formulaire ---
function openClientForm(appId){
  editingClientId = appId || null;
  const c = appId ? allClients.find(x => x.app_id === appId) : null;
  document.getElementById('client-form-title').textContent = c ? 'Modifier le client' : 'Nouveau client';
  document.getElementById('cf-prenom').value  = c ? (c.prenom||'') : '';
  document.getElementById('cf-nom').value     = c ? (c.nom||'')    : '';
  document.getElementById('cf-tel').value     = c ? (c.tel||'')    : '';
  document.getElementById('cf-tel-interlocuteur').value = c ? (c.tel_interlocuteur||'') : '';
  document.getElementById('cf-type-client').value = c ? (c.type_client||'particulier') : 'particulier';
  document.getElementById('cf-entreprise-nom').value = c ? (c.entreprise_nom||'') : '';
  document.getElementById('cf-entreprise-siret').value = c ? (c.entreprise_siret||'') : '';
  document.getElementById('cf-entreprise-fields').style.display = (c && c.type_client === 'professionnel') ? 'block' : 'none';
  document.getElementById('cf-email').value   = c ? (c.email||'')  : '';
  document.getElementById('cf-adresse').value = c ? (c.adresse||''): '';
  document.getElementById('cf-cp').value      = c ? (c.cp||'')     : '';
  document.getElementById('cf-ville').value   = c ? (c.ville||'')  : '';
  document.getElementById('cf-note').value    = c ? (c.note||'')   : '';
  showView('client-form');
}

document.getElementById('cf-type-client').addEventListener('change', (e) => {
  document.getElementById('cf-entreprise-fields').style.display = e.target.value === 'professionnel' ? 'block' : 'none';
});

document.getElementById('newrdv-type-client').addEventListener('change', (e) => {
  document.getElementById('newrdv-entreprise-fields').style.display = e.target.value === 'professionnel' ? 'block' : 'none';
});

// --- Sauvegarde ---
document.getElementById('client-form-save').addEventListener('click', async () => {
  const nom = document.getElementById('cf-nom').value.trim();
  const prenom = document.getElementById('cf-prenom').value.trim();
  if(!nom && !prenom){ showToast('Renseignez au moins le nom ou le prénom', true); return; }
  const btn = document.getElementById('client-form-save');
  btn.disabled = true; btn.textContent = 'Enregistrement…';
  const row = {
    nom, prenom,
    tel:     document.getElementById('cf-tel').value.trim(),
    tel_interlocuteur: document.getElementById('cf-tel-interlocuteur').value.trim() || null,
    type_client: document.getElementById('cf-type-client').value,
    entreprise_nom: document.getElementById('cf-type-client').value === 'professionnel' ? document.getElementById('cf-entreprise-nom').value.trim() : null,
    entreprise_siret: document.getElementById('cf-type-client').value === 'professionnel' ? document.getElementById('cf-entreprise-siret').value.trim() : null,
    email:   document.getElementById('cf-email').value.trim(),
    adresse: document.getElementById('cf-adresse').value.trim(),
    cp:      document.getElementById('cf-cp').value.trim(),
    ville:   document.getElementById('cf-ville').value.trim(),
    note:    document.getElementById('cf-note').value.trim(),
  };
  try{
    if(editingClientId){
      const { error } = await sb.from(CLIENTS_TABLE).update(row).eq('app_id', editingClientId);
      if(error) throw error;

      // Synchroniser les CR et RDV liés à ce client
      const clientFields = {
        nom: row.nom, prenom: row.prenom,
        tel: row.tel, email: row.email,
        adresse: row.adresse, cp: row.cp, ville: row.ville,
        type_client: row.type_client, entreprise_nom: row.entreprise_nom, entreprise_siret: row.entreprise_siret
      };
      try{
        await sb.from(TABLE).update(clientFields).eq('client_id', editingClientId);
        await sb.from(RDV_TABLE).update(clientFields).eq('client_id', editingClientId);
        // Mettre à jour le cache local
        reports.forEach(r => {
          if(r.client_id === editingClientId){
            Object.assign(r, clientFields);
          }
        });
        // Recharger depuis Supabase pour avoir les données à jour dans les dossiers
        await loadReportsFromSupabase();
      }catch(syncErr){
        console.error('Erreur synchro CR/RDV :', syncErr);
      }
    } else {
      row.app_id = 'cli_' + Date.now();
      const { error } = await sb.from(CLIENTS_TABLE).insert(row);
      if(error) throw error;
      editingClientId = row.app_id;
    }
    await loadClients();
    showToast('Client enregistré');
    showClientDetail(editingClientId);
    showView('client-detail');
  }catch(e){
    console.error('Erreur sauvegarde client :', e);
    if(e.code === '23505' && (e.message||'').includes('email')){
      showToast('Cet email est déjà utilisé par un autre client', true);
    } else {
      showToast('Erreur sauvegarde client', true);
    }
  }
  btn.disabled = false; btn.textContent = 'Enregistrer';
});

// --- Suppression ---
async function deleteClient(appId){
  if(!confirm('Supprimer ce client ? Les interventions ne seront pas supprimées.')) return;
  try{
    const { error } = await sb.from(CLIENTS_TABLE).delete().eq('app_id', appId);
    if(error) throw error;
    await loadClients();
    showToast('Client supprimé');
    showView('clients');
    renderClientsList(document.getElementById('client-search').value);
  }catch(e){ showToast('Erreur suppression', true); }
}

// --- Navigation onglet Clients ---
document.getElementById('tab-clients') && document.getElementById('tab-clients').addEventListener('click', async () => {
  await loadClients();
  // Les RDV du site public n'ont pas de fiche : on les rattache avant d'afficher la liste
  try{
    if(!agendaRdvs.length) agendaRdvs = await loadAgendaFromSupabase();
    await rattacherRdvsAuxClients();
  }catch(e){ console.error('Rattachement RDV (onglet Clients) :', e); }
  clientsModeDevis = false;
  majClientsMode();
  renderClientsList('');
  chargerRdvAnnules().then(() => { if(!clientsModeDevis) renderClientsList(document.getElementById('client-search').value); });
});

document.getElementById('client-new-btn') && document.getElementById('client-new-btn').addEventListener('click', () => openClientForm(null));
document.getElementById('client-detail-back') && document.getElementById('client-detail-back').addEventListener('click', () => { showView('clients'); if(clientsModeDevis) renderTousLesDevis(); else renderClientsList(document.getElementById('client-search').value); });
document.getElementById('client-form-back') && document.getElementById('client-form-back').addEventListener('click', () => {
  if(editingClientId) showClientDetail(editingClientId);
  else { showView('clients'); renderClientsList(''); }
});

// --- Mode "Devis créés" dans l'onglet Clients ---
let clientsModeDevis = false;
let tousLesDevis = [];

function majClientsMode(){
  const bc = document.getElementById('clients-mode-clients');
  const bd = document.getElementById('clients-mode-devis');
  if(!bc || !bd) return;
  bc.className = 'btn ' + (clientsModeDevis ? 'btn-outline' : 'btn-primary');
  bd.className = 'btn ' + (clientsModeDevis ? 'btn-primary' : 'btn-outline');
  document.getElementById('devis-filtre-statut').style.display = clientsModeDevis ? 'block' : 'none';
  document.getElementById('client-search').placeholder = clientsModeDevis ? 'Rechercher un devis (n°, nom du client)…' : 'Rechercher un client (nom, tél, email)…';
}

async function renderTousLesDevis(){
  const el = document.getElementById('clients-list');
  el.innerHTML = '<div class="empty">Chargement…</div>';
  try{
    const { data, error } = await sb.from('devis')
      .select('app_id,numero,client_id,rapport_app_id,client_nom,client_prenom,montant_total,date_emission,statut,statut_client,created_at')
      .order('created_at', { ascending: false });
    if(error) throw error;
    tousLesDevis = data || [];
  }catch(e){
    console.error('Erreur chargement devis :', e);
    el.innerHTML = '<div class="empty">Erreur de chargement des devis</div>';
    return;
  }
  const countEl = document.getElementById('clients-total-count');
  if(countEl) countEl.textContent = `(${tousLesDevis.length} devis)`;
  filtrerAfficherDevis();
}

function filtrerAfficherDevis(){
  const el = document.getElementById('clients-list');
  const q = (document.getElementById('client-search').value || '').trim().toLowerCase();
  const st = document.getElementById('devis-filtre-statut').value;
  const liste = tousLesDevis.filter(d => {
    if(st && (d.statut_client || 'en_attente') !== st) return false;
    if(!q) return true;
    return (d.numero||'').toLowerCase().includes(q) || `${d.client_prenom||''} ${d.client_nom||''}`.toLowerCase().includes(q);
  });
  if(!liste.length){ el.innerHTML = '<div class="empty">Aucun devis trouvé</div>'; return; }
  el.innerHTML = liste.map(d => {
    const info = DEVIS_STATUT_INFO[d.statut_client] || DEVIS_STATUT_INFO.en_attente;
    const nom = `${d.client_prenom||''} ${d.client_nom||''}`.trim() || '—';
    return `<div class="list-item" data-devis-id="${escapeHtml(d.app_id)}" style="cursor:pointer;">
      <div style="display:flex;justify-content:space-between;align-items:center;gap:0.5rem;">
        <strong>Devis ${escapeHtml(d.numero||'')} — ${escapeHtml(nom)}</strong>
        <span class="badge" style="background:${info.couleur}22;color:${info.couleur};border:1px solid ${info.couleur};font-size:0.72rem;white-space:nowrap;">${info.label}</span>
      </div>
      <div style="font-size:0.85rem;color:var(--text-muted);margin-top:0.2rem;">
        ${d.montant_total ? parseFloat(d.montant_total).toFixed(2) + ' €' : ''}${d.date_emission ? ' · ' + dateFrLong(d.date_emission) : ''}${d.statut === 'envoye' ? ' · envoyé' : ''}
      </div>
    </div>`;
  }).join('');
  el.querySelectorAll('[data-devis-id]').forEach(item => {
    item.addEventListener('click', async () => {
      const d = tousLesDevis.find(x => x.app_id === item.dataset.devisId);
      if(!d) return;
      if(d.client_id && allClients.find(c => c.app_id === d.client_id)){
        await showClientDetail(d.client_id);
      } else if(d.rapport_app_id){
        const r = reports.find(x => x.id === d.rapport_app_id || x.app_id === d.rapport_app_id);
        if(r){ showView('detail'); showDetail(r); } else showToast('Dossier introuvable', true);
      } else showToast('Aucun client ou dossier lié à ce devis', true);
    });
  });
}

document.getElementById('clients-mode-clients') && document.getElementById('clients-mode-clients').addEventListener('click', () => {
  clientsModeDevis = false;
  majClientsMode();
  renderClientsList(document.getElementById('client-search').value);
});
document.getElementById('clients-mode-devis') && document.getElementById('clients-mode-devis').addEventListener('click', async () => {
  clientsModeDevis = true;
  majClientsMode();
  await renderTousLesDevis();
});
document.getElementById('devis-filtre-statut') && document.getElementById('devis-filtre-statut').addEventListener('change', filtrerAfficherDevis);

document.getElementById('client-search') && document.getElementById('client-search').addEventListener('input', e => {
  if(clientsModeDevis) filtrerAfficherDevis();
  else renderClientsList(e.target.value);
});

// --- Recherche client dans formulaire CR ---
(function initCRClientSearch(){
  const input = document.getElementById('f-client-search');
  const box   = document.getElementById('f-client-results');
  if(!input || !box) return;

  let timer = null;
  function renderResults(q){
    const list = q
      ? allClients.filter(c =>
          (c.nom||'').toLowerCase().includes(q) ||
          (c.prenom||'').toLowerCase().includes(q) ||
          (c.tel||'').includes(q) ||
          (c.email||'').toLowerCase().includes(q))
      : [];
    if(!list.length){ box.style.display = 'none'; return; }
    box.innerHTML = list.map(c => `
      <div class="cr-client-item" data-app-id="${escapeHtml(c.app_id)}"
        style="padding:0.55rem 0.8rem;cursor:pointer;border-bottom:1px solid var(--border);font-size:0.88rem;">
        <strong>${escapeHtml(clientDisplayName(c))}</strong>
        <span style="color:var(--text-muted);font-size:0.8rem;margin-left:0.4rem;">${escapeHtml(c.tel||'')} ${escapeHtml(c.ville||'')}</span>
      </div>`).join('');
    box.style.display = 'block';
    box.querySelectorAll('.cr-client-item').forEach(el => {
      el.addEventListener('click', () => {
        const c = allClients.find(x => x.app_id === el.dataset.appId);
        if(!c) return;
        document.getElementById('f-nom').value     = c.nom     || '';
        document.getElementById('f-prenom').value  = c.prenom  || '';
        document.getElementById('f-tel').value     = c.tel     || '';
        document.getElementById('f-email').value   = c.email   || '';
        document.getElementById('f-adresse').value = c.adresse || '';
        document.getElementById('f-cp').value      = c.cp      || '';
        document.getElementById('f-ville').value   = c.ville   || '';
        input.value = clientDisplayName(c);
        input.dataset.selectedClientId = c.app_id;
        box.style.display = 'none';
        showToast('Infos client pré-remplies');
      });
    });
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim().toLowerCase();
    timer = setTimeout(async () => {
      await loadClients();
      renderResults(q);
    }, 200);
  });
  input.addEventListener('focus', async () => {
    await loadClients();
    renderResults(input.value.trim().toLowerCase());
  });
  document.addEventListener('click', e => {
    if(!box.contains(e.target) && e.target !== input) box.style.display = 'none';
  });
})();

// Client actuellement associé au compte-rendu (rappel sous le champ de recherche)
function majClientActuelCR(){
  const el = document.getElementById('f-client-actuel'); if(!el) return;
  const nom = [document.getElementById('f-prenom')?.value, document.getElementById('f-nom')?.value].filter(Boolean).join(' ').trim();
  el.textContent = nom ? 'Client actuel : ' + nom : '';
}
(function(){
  const _gts = goToStep;
  goToStep = function(n){ const r = _gts.apply(this, arguments); try{ if(n === 1) majClientActuelCR(); }catch(e){} return r; };
})();
document.getElementById('f-client-results')?.addEventListener('click', () => setTimeout(majClientActuelCR, 0));

// --- Recherche client dans formulaire Nouveau RDV ---
(function initNewRdvClientSearch(){
  const input = document.getElementById('newrdv-client-search');
  const box   = document.getElementById('newrdv-client-results');
  if(!input || !box) return;

  let timer = null;
  function renderResults(q){
    const list = q
      ? allClients.filter(c =>
          (c.nom||'').toLowerCase().includes(q) ||
          (c.prenom||'').toLowerCase().includes(q) ||
          (c.tel||'').includes(q) ||
          (c.email||'').toLowerCase().includes(q))
      : [];
    if(!list.length){ box.style.display = 'none'; return; }
    box.innerHTML = list.map(c => `
      <div class="newrdv-client-item" data-app-id="${escapeHtml(c.app_id)}"
        style="padding:0.55rem 0.8rem;cursor:pointer;border-bottom:1px solid var(--border);font-size:0.88rem;">
        <strong>${escapeHtml(clientDisplayName(c))}</strong>
        <span style="color:var(--text-muted);font-size:0.8rem;margin-left:0.4rem;">${escapeHtml(c.tel||'')} ${escapeHtml(c.ville||'')}</span>
      </div>`).join('');
    box.style.display = 'block';
    box.querySelectorAll('.newrdv-client-item').forEach(el => {
      el.addEventListener('click', () => {
        const c = allClients.find(x => x.app_id === el.dataset.appId);
        if(!c) return;
        document.getElementById('newrdv-prenom').value  = c.prenom  || '';
        document.getElementById('newrdv-nom').value     = c.nom     || '';
        document.getElementById('newrdv-tel').value     = c.tel     || '';
        document.getElementById('newrdv-tel-interlocuteur').value = c.tel_interlocuteur || '';
        document.getElementById('newrdv-type-client').value = c.type_client || 'particulier';
        document.getElementById('newrdv-entreprise-nom').value = c.entreprise_nom || '';
        document.getElementById('newrdv-entreprise-siret').value = c.entreprise_siret || '';
        document.getElementById('newrdv-entreprise-fields').style.display = c.type_client === 'professionnel' ? 'block' : 'none';
        document.getElementById('newrdv-email').value   = c.email   || '';
        document.getElementById('newrdv-adresse').value = c.adresse || '';
        document.getElementById('newrdv-adresse2').value = '';
        document.getElementById('newrdv-cp').value      = c.cp      || '';
        document.getElementById('newrdv-ville').value   = c.ville   || '';
        window._newRdvDistanceKm = null;
        document.getElementById('newrdv-distance-info').style.display = 'none';
        geocoderEtCalculerDistanceRDV(c.adresse, c.cp, c.ville);
        input.value = clientDisplayName(c);
        input.dataset.selectedClientId = c.app_id;
        box.style.display = 'none';
        showToast('Infos client pré-remplies');
      });
    });
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim().toLowerCase();
    timer = setTimeout(async () => {
      await loadClients();
      renderResults(q);
    }, 200);
  });
  input.addEventListener('focus', async () => {
    await loadClients();
    renderResults(input.value.trim().toLowerCase());
  });
  document.addEventListener('click', e => {
    if(!box.contains(e.target) && e.target !== input) box.style.display = 'none';
  });
})();

// --- Recherche client dans formulaire Dépôt ---
(function initDepotClientSearch(){
  const input = document.getElementById('depot-client-search');
  const box   = document.getElementById('depot-client-results');
  if(!input || !box) return;

  let timer = null;
  function renderResults(q){
    const list = q
      ? allClients.filter(c =>
          (c.nom||'').toLowerCase().includes(q) ||
          (c.prenom||'').toLowerCase().includes(q) ||
          (c.tel||'').includes(q) ||
          (c.email||'').toLowerCase().includes(q))
      : [];
    if(!list.length){ box.style.display = 'none'; return; }
    box.innerHTML = list.map(c => `
      <div class="depot-client-item" data-app-id="${escapeHtml(c.app_id)}"
        style="padding:0.55rem 0.8rem;cursor:pointer;border-bottom:1px solid var(--border);font-size:0.88rem;">
        <strong>${escapeHtml(clientDisplayName(c))}</strong>
        <span style="color:var(--text-muted);font-size:0.8rem;margin-left:0.4rem;">${escapeHtml(c.tel||'')} ${escapeHtml(c.ville||'')}</span>
      </div>`).join('');
    box.style.display = 'block';
    box.querySelectorAll('.depot-client-item').forEach(el => {
      el.addEventListener('click', () => {
        const c = allClients.find(x => x.app_id === el.dataset.appId);
        if(!c) return;
        document.getElementById('depot-edit-prenom').value  = c.prenom  || '';
        document.getElementById('depot-edit-nom').value     = c.nom     || '';
        document.getElementById('depot-edit-tel').value     = c.tel     || '';
        document.getElementById('depot-edit-email').value   = c.email   || '';
        document.getElementById('depot-edit-adresse').value = c.adresse || '';
        document.getElementById('depot-edit-cp').value      = c.cp      || '';
        document.getElementById('depot-edit-ville').value   = c.ville   || '';
        input.value = clientDisplayName(c);
        input.dataset.selectedClientId = c.app_id;
        box.style.display = 'none';
        showToast('Infos client pré-remplies');
      });
    });
  }

  input.addEventListener('input', () => {
    clearTimeout(timer);
    const q = input.value.trim().toLowerCase();
    timer = setTimeout(async () => {
      await loadClients();
      renderResults(q);
    }, 200);
  });
  input.addEventListener('focus', async () => {
    await loadClients();
    renderResults(input.value.trim().toLowerCase());
  });
  document.addEventListener('click', e => {
    if(!box.contains(e.target) && e.target !== input) box.style.display = 'none';
  });
})();

// --- Réinitialiser la recherche client quand on ouvre un nouveau RDV ---
const _origAgendaNewBtn = document.getElementById('agenda-new-btn');
if(_origAgendaNewBtn){
  _origAgendaNewBtn.addEventListener('click', () => {
    setTimeout(() => {
      const inp = document.getElementById('newrdv-client-search');
      if(inp){ inp.value = ''; delete inp.dataset.selectedClientId; }
      const box = document.getElementById('newrdv-client-results');
      if(box) box.style.display = 'none';
    }, 50);
  });
}

// --- Création auto client à la validation d'un CR ---
async function findOrCreateClient(nom, prenom, tel, email, adresse, cp, ville){
  if(!nom && !prenom && !tel && !email) return null;
  try{
    // Chercher en base directement (pas le cache local qui peut être vieux)
    let existing = null;
    if(tel && tel.trim()){
      const { data } = await sb.from(CLIENTS_TABLE).select('app_id').eq('tel', tel.trim()).maybeSingle();
      existing = data;
    }
    if(!existing && email && email.trim()){
      const { data } = await sb.from(CLIENTS_TABLE).select('app_id').eq('email', email.trim()).maybeSingle();
      existing = data;
    }
    if(existing) return existing.app_id;
    // Créer (avec upsert sur app_id pour éviter les doublons en cas de race condition)
    const row = {
      app_id: 'cli_'+Date.now()+'_'+Math.random().toString(36).slice(2,6),
      nom: nom||'', prenom: prenom||'',
      tel: tel||'', email: email||'',
      adresse: adresse||'', cp: cp||'', ville: ville||''
    };
    const { data: inserted, error } = await sb.from(CLIENTS_TABLE).insert(row).select('app_id').single();
    if(error) throw error;
    allClients.push(row);
    return inserted.app_id;
  }catch(e){
    console.error('Erreur création client auto :', e);
    return null;
  }
}

// --- showView helper (si pas déjà existant) ---
function showView(viewName){
  document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b.dataset.view === viewName));
  document.querySelectorAll('.view').forEach(v => v.classList.toggle('active', v.id === 'view-' + viewName));
}

// ==================== ATTESTATION NON-RÉPARABILITÉ ====================
const LOGO_BASE64 = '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';

// Afficher/cacher le champ "Autre"
document.querySelectorAll('input[name="attest-raison"]').forEach(radio => {
  radio.addEventListener('change', () => {
    document.getElementById('attest-raison-autre').style.display =
      radio.value === 'autre' && radio.checked ? 'block' : 'none';
  });
});

// Ouvrir la modale
document.getElementById('attestation-btn').addEventListener('click', () => {
  document.getElementById('attestation-modal').style.display = 'flex';
  initSignatureCanvas();
});

document.getElementById('attestation-cancel').addEventListener('click', () => {
  document.getElementById('attestation-modal').style.display = 'none';
});

// --- Canvas signature ---
function initSignatureCanvas(){
  const canvas = document.getElementById('signature-canvas');
  const ctx = canvas.getContext('2d');
  // Ajuster la résolution
  const rect = canvas.getBoundingClientRect();
  canvas.width = rect.width * window.devicePixelRatio;
  canvas.height = 120 * window.devicePixelRatio;
  ctx.scale(window.devicePixelRatio, window.devicePixelRatio);
  ctx.strokeStyle = '#1a1a2e';
  ctx.lineWidth = 2;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  let drawing = false;

  function getPos(e){
    const r = canvas.getBoundingClientRect();
    const src = e.touches ? e.touches[0] : e;
    return { x: (src.clientX - r.left), y: (src.clientY - r.top) };
  }
  function start(e){ e.preventDefault(); drawing = true; const p = getPos(e); ctx.beginPath(); ctx.moveTo(p.x, p.y); }
  function move(e){ e.preventDefault(); if(!drawing) return; const p = getPos(e); ctx.lineTo(p.x, p.y); ctx.stroke(); }
  function end(){ drawing = false; }

  canvas.removeEventListener('mousedown', canvas._mdown);
  canvas.removeEventListener('mousemove', canvas._mmove);
  canvas.removeEventListener('mouseup', canvas._mup);
  canvas.removeEventListener('touchstart', canvas._tstart);
  canvas.removeEventListener('touchmove', canvas._tmove);
  canvas.removeEventListener('touchend', canvas._tend);

  canvas._mdown = start; canvas._mmove = move; canvas._mup = end;
  canvas._tstart = start; canvas._tmove = move; canvas._tend = end;
  canvas.addEventListener('mousedown', start);
  canvas.addEventListener('mousemove', move);
  canvas.addEventListener('mouseup', end);
  canvas.addEventListener('touchstart', start, { passive: false });
  canvas.addEventListener('touchmove', move, { passive: false });
  canvas.addEventListener('touchend', end);
}

document.getElementById('signature-clear').addEventListener('click', () => {
  const canvas = document.getElementById('signature-canvas');
  const ctx = canvas.getContext('2d');
  ctx.clearRect(0, 0, canvas.width, canvas.height);
});

// --- Génération PDF ---
document.getElementById('attestation-generate').addEventListener('click', async () => {
  const btn = document.getElementById('attestation-generate');
  btn.disabled = true; btn.textContent = 'Génération…';

  // Récupérer les données depuis currentDetailReport (plus depuis les champs du formulaire)
  const r = currentDetailReport || {};
  const nom       = (r.nom     || '').trim();
  const prenom    = (r.prenom  || '').trim();
  const adresse   = (r.adresse || '').trim();
  const cp        = (r.cp      || '').trim();
  const ville     = (r.ville   || '').trim();
  const email     = (r.email   || '').trim();
  const appareil  = (r.appareil|| '').trim();
  const marque    = (r.marque  || '').trim();
  const modele    = (r.modele  || '').trim();
  const serie     = (r.serie   || r.numSerie || '').trim();
  const panne     = (r.panne   || r.symptomes || '').trim();
  const dateStr   = new Date().toLocaleDateString('fr-FR', { day:'numeric', month:'long', year:'numeric' });

  const raisonVal = document.querySelector('input[name="attest-raison"]:checked')?.value || 'economique';
  const raisonMap = {
    economique: 'Le coût de réparation serait disproportionné par rapport à la valeur résiduelle du bien.',
    piece: 'La ou les pièces nécessaires à la réparation sont introuvables ou ne sont plus commercialisées.',
    autre: document.getElementById('attest-raison-autre')?.value.trim() || 'Autre raison.'
  };
  const raisonTexte = raisonMap[raisonVal];

  // Signature
  const canvas = document.getElementById('signature-canvas');
  const signatureDataUrl = canvas.toDataURL('image/png');

  // jsPDF
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF({ unit: 'mm', format: 'a4' });
  const W = 210, margin = 20;
  let y = 20;

  // Logo
  try {
    doc.addImage('data:image/png;base64,' + LOGO_BASE64, 'PNG', margin, y, 35, 35);
  } catch(e) {}

  // En-tête entreprise
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(13, 27, 42);
  doc.text('TECHNIK-HOME', 62, y + 8);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.text('Jonathan Waeytens — Technicien indépendant', 62, y + 14);
  doc.text('165 rue Emile Zola, App. 1, Bât. A — 62300 Lens', 62, y + 19);
  doc.text('Tél : 07 59 70 54 97 — technikhome.fr', 62, y + 24);

  // Ligne séparatrice
  y += 42;
  doc.setDrawColor(245, 166, 35);
  doc.setLineWidth(0.8);
  doc.line(margin, y, W - margin, y);
  y += 8;

  // Titre
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  doc.setTextColor(13, 27, 42);
  doc.text('ATTESTATION DE NON-RÉPARABILITÉ', W / 2, y, { align: 'center' });
  y += 12;

  // Intro
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.setTextColor(40, 40, 40);
  const introText = `Je soussigné Jonathan Waeytens, technicien indépendant, atteste que l'appareil désigné ci-dessous a fait l'objet d'un diagnostic technique complet et a été déclaré techniquement / économiquement irréparable.`;
  const introLines = doc.splitTextToSize(introText, W - margin * 2);
  doc.text(introLines, margin, y);
  y += introLines.length * 5 + 8;

  // Section client
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(margin, y, W - margin * 2, 28, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(245, 166, 35);
  doc.text('INFORMATIONS CLIENT', margin + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(40, 40, 40);
  doc.text(`Nom : ${prenom} ${nom}`, margin + 4, y + 13);
  doc.text(`Adresse : ${adresse}, ${cp} ${ville}`, margin + 4, y + 19);
  if(email) doc.text(`Email : ${email}`, margin + 4, y + 25);
  y += 34;

  // Section appareil
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(margin, y, W - margin * 2, 32, 3, 3, 'F');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(245, 166, 35);
  doc.text('APPAREIL CONCERNÉ', margin + 4, y + 6);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(40, 40, 40);
  doc.text(`Type : ${appareil}`, margin + 4, y + 13);
  if(marque || modele) doc.text(`Marque / Modèle : ${marque}${modele ? ' — ' + modele : ''}`, margin + 4, y + 19);
  if(serie) doc.text(`Numéro de série : ${serie}`, margin + 4, y + 25);
  const panneLines = doc.splitTextToSize(`Panne constatée : ${panne}`, W - margin * 2 - 8);
  if(serie) { y += 32; } else { y += 26; }
  doc.setFillColor(245, 247, 250);
  doc.roundedRect(margin, y, W - margin * 2, panneLines.length * 5 + 8, 3, 3, 'F');
  doc.text(panneLines, margin + 4, y + 6);
  y += panneLines.length * 5 + 14;

  // Raison
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(10);
  doc.setTextColor(224, 88, 79);
  doc.text('En effet :', margin, y);
  y += 6;
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(40, 40, 40);
  doc.setFontSize(10);
  const raisonLines = doc.splitTextToSize(raisonTexte, W - margin * 2);
  doc.text(raisonLines, margin, y);
  y += raisonLines.length * 5 + 8;

  // Mention légale
  doc.setFontSize(9);
  doc.setTextColor(100, 100, 100);
  const mentionText = "Cette attestation est délivrée à la demande de l'intéressé(e), pour servir et valoir ce que de droit.";
  const mentionLines = doc.splitTextToSize(mentionText, W - margin * 2);
  doc.text(mentionLines, margin, y);
  y += mentionLines.length * 5 + 10;

  // Date + lieu
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(10);
  doc.setTextColor(40, 40, 40);
  doc.text(`Fait à Lens, le ${dateStr}`, margin, y);
  y += 10;

  // Signature
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(80, 80, 80);
  doc.text('Signature du technicien', margin, y);
  y += 4;
  try {
    doc.addImage(signatureDataUrl, 'PNG', margin, y, 60, 20);
  } catch(e) {}
  y += 24;

  // Pied de page
  doc.setDrawColor(245, 166, 35);
  doc.setLineWidth(0.5);
  doc.line(margin, y, W - margin, y);
  y += 5;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8);
  doc.setTextColor(130, 130, 130);
  doc.text('Technik-Home — SIRET : en cours — TVA non applicable, art. 293B du CGI', W / 2, y, { align: 'center' });
  doc.text('Réparer, c\'est notre nature.', W / 2, y + 4, { align: 'center' });

  // Générer le PDF en base64
  const pdfBase64 = doc.output('datauristring').split(',')[1];

  // Envoyer par email si email disponible
  if(email){
    try{
      const clientName = `${prenom} ${nom}`.trim();
      const brevoRes = await fetch(`${SUPABASE_URL}/functions/v1/send-attestation`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`
        },
        body: JSON.stringify({
          email, nom: clientName,
          pdf_base64: pdfBase64,
          appareil, date: dateStr
        })
      });
      if(brevoRes.ok){
        showToast('Attestation envoyée par email');
      } else {
        showToast('PDF généré — échec envoi email', true);
        doc.save(`attestation_${nom}_${prenom}.pdf`);
      }
    }catch(e){
      console.error('Erreur envoi attestation :', e);
      doc.save(`attestation_${nom}_${prenom}.pdf`);
      showToast('PDF téléchargé (envoi email échoué)', true);
    }
  } else {
    doc.save(`attestation_${nom}_${prenom}.pdf`);
    showToast('PDF téléchargé — aucun email renseigné');
  }

  document.getElementById('attestation-modal').style.display = 'none';
  btn.disabled = false;
  btn.textContent = 'Générer & Envoyer PDF';
});


function checkDraft(){
  try{
    const raw = localStorage.getItem(DRAFT_KEY);
    if(!raw) return;
    const draft = JSON.parse(raw);
    if(!hasDraftContent(draft)){
      clearDraft();
      return;
    }
    const nom = (draft.prenom || draft.nom) ? `${draft.prenom||''} ${draft.nom||''}`.trim() : 'sans nom';
    if(confirm(`Un brouillon de compte-rendu non terminé a été trouvé (${nom}, réf. ${draft.ref||''}). Voulez-vous le reprendre ?`)){
      // Si le brouillon correspond à un compte-rendu déjà enregistré, on l'édite ; sinon on charge le brouillon tel quel
      if(draft.id){
        const existing = reports.find(r => r.id === draft.id);
        if(existing){
          loadIntoForm(draft);
        } else {
          loadIntoForm(draft);
        }
      } else {
        loadIntoForm(draft);
      }
      document.querySelectorAll('.tab-btn').forEach(b => b.classList.remove('active'));
      document.querySelectorAll('.view').forEach(v => v.classList.remove('active'));
      document.getElementById('view-form').classList.add('active');
      goToStep(draft._draftStep || 1);
    } else {
      clearDraft();
    }
  }catch(e){}
}




// ===================== CODES DÉFAUTS =====================
const CD_VERSION = '20261205'; // à changer quand codes-defauts.json est régénéré
let _cdData = null, _cdPromise = null;
function cdCharger(){
  if(_cdData) return Promise.resolve(_cdData);
  if(!_cdPromise){
    _cdPromise = fetch('codes-defauts.json?v=' + CD_VERSION).then(r => {
      if(!r.ok) throw new Error('HTTP ' + r.status);
      return r.json();
    }).then(d => { _cdData = d; return d; }).catch(e => { _cdPromise = null; throw e; });
  }
  return _cdPromise;
}
function cdNorm(t){ return String(t||'').toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g,'').replace(/[^a-z0-9]+/g,' ').trim(); }
function cdAppareilDe(nom){
  const n = cdNorm(nom);
  if(!n) return '';
  if(/refrigerateur|congelateur|frigo|cave a vin|combine/.test(n)) return 'Froid';
  if(/lave linge/.test(n)) return 'Lave-linge';
  if(/lave vaisselle/.test(n)) return 'Lave-vaisselle';
  if(/seche linge/.test(n)) return 'Sèche-linge';
  if(/lavante/.test(n)) return 'Lavante-séchante';
  if(/plaque/.test(n)) return 'Plaque de cuisson';
  if(/micro/.test(n)) return 'Micro-ondes';
  if(/^four|four /.test(n)) return 'Four';
  return '';
}
// --- codes personnels (agenda_config.codes_perso, repli localStorage) ---
let _cdPerso = null;
async function cdChargerPerso(){
  if(_cdPerso) return _cdPerso;
  let l = null;
  try{
    const { data, error } = await sb.from(AGENDA_CONFIG_TABLE).select('codes_perso').eq('id',1).maybeSingle();
    if(!error && data && data.codes_perso) l = JSON.parse(data.codes_perso);
    else if(error) throw error;
  }catch(e){
    try{ l = JSON.parse(localStorage.getItem('cd_perso') || 'null'); }catch(_){}
  }
  _cdPerso = Array.isArray(l) ? l : [];
  return _cdPerso;
}
async function cdSauverPerso(){
  try{ localStorage.setItem('cd_perso', JSON.stringify(_cdPerso)); }catch(_){}
  const { error } = await sb.from(AGENDA_CONFIG_TABLE).update({ codes_perso: JSON.stringify(_cdPerso) }).eq('id',1);
  if(error){ console.error(error); showToast('Enregistré sur cet appareil seulement (colonne codes_perso manquante ?)', true); return false; }
  return true;
}
async function cdInit(root, opts){
  if(!root) return;
  opts = opts || {};
  root.innerHTML = '<div style="color:var(--text-muted);padding:0.5rem;">Chargement…</div>';
  let d, perso;
  try{ d = await cdCharger(); perso = await cdChargerPerso(); }
  catch(e){ root.innerHTML = '<div style="color:var(--red,#e0584f);padding:0.5rem;">Impossible de charger codes-defauts.json (' + escapeHtml(e.message) + '). Vérifie qu\'il est déployé à côté de index.html.</div>'; return; }
  const cle = c => cdNorm(c.a) + '|' + cdNorm(c.m) + '|' + cdNorm(c.c) + '|' + cdNorm(c.s);
  const tous = () => {
    const masques = new Set(perso.filter(x => x.o).map(x => x.o));
    return d.codes.filter(c => !masques.has(cle(c))).concat(perso.filter(x => !x.h));
  };
  const tri = (a,b) => a.localeCompare(b,'fr');
  let fa = '', fm = '', edit = null;
  const chip = (txt, actif, attr) => '<button type="button" ' + attr + ' style="flex:0 0 auto;padding:0.28rem 0.75rem;border-radius:16px;border:1px solid ' + (actif ? 'var(--orange)' : 'var(--border)') + ';background:' + (actif ? 'var(--orange)' : 'transparent') + ';color:' + (actif ? '#fff' : 'inherit') + ';font-size:0.82rem;cursor:pointer;">' + txt + '</button>';
  const ligne = h => '<div style="display:flex;gap:0.4rem;overflow-x:auto;padding-bottom:0.35rem;margin-bottom:0.4rem;">' + h + '</div>';
  root.innerHTML =
    '<div style="display:flex;gap:0.6rem;flex-wrap:wrap;align-items:flex-start;margin-bottom:0.6rem;">' +
      '<div class="cd-chips-a" style="flex:1 1 190px;"></div><div class="cd-chips-m" style="flex:1 1 190px;"></div>' +
      '<button type="button" class="btn btn-primary cd-add" style="flex:0 0 auto;">Ajouter</button>' +
    '</div>' +
    '<input type="search" class="cd-q" placeholder="Filtrer les codes (ex : E24, pompe…)" style="width:100%;display:none;margin-bottom:0.6rem;" autocomplete="off">' +
    '<div class="cd-form" style="display:none;border:1px solid var(--orange);border-radius:10px;padding:0.8rem;margin-bottom:0.8rem;"></div>' +
    '<div class="cd-info" style="font-size:0.82rem;color:var(--text-muted);margin:0.2rem 0 0.6rem;"></div>' +
    '<div class="cd-extra"></div><div class="cd-res"></div>';
  const q = root.querySelector('.cd-q'), form = root.querySelector('.cd-form');
  const ca = root.querySelector('.cd-chips-a'), cm = root.querySelector('.cd-chips-m');
  const info = root.querySelector('.cd-info'), extra = root.querySelector('.cd-extra'), res = root.querySelector('.cd-res');
  const badge = (t, c) => '<span style="display:inline-block;font-size:0.7rem;padding:1px 7px;border-radius:10px;background:' + c + ';color:#fff;margin-left:0.3rem;">' + t + '</span>';
  const bloc = (titre, txt) => txt ? '<div style="margin-top:0.35rem;"><span style="color:var(--text-muted);font-size:0.78rem;">' + titre + '</span><div style="white-space:pre-wrap;">' + escapeHtml(txt) + '</div></div>' : '';

  function combo(host, o){
    host.innerHTML = '<div style="position:relative;"><input class="cb-i" type="text" autocomplete="off" placeholder="' + escapeHtml(o.ph) + '" style="width:100%;padding-right:2rem;' + (o.value ? 'font-weight:600;color:var(--orange);' : '') + '"' + (o.disabled ? ' disabled' : '') + '>' +
      '<span class="cb-x" style="position:absolute;right:0.6rem;top:50%;transform:translateY(-50%);cursor:pointer;color:var(--text-muted);user-select:none;">' + (o.value ? '✕' : '▾') + '</span>' +
      '<div class="cb-l" style="display:none;position:absolute;left:0;right:0;top:100%;margin-top:4px;max-height:280px;overflow-y:auto;background:var(--card-bg);border:1px solid var(--border);border-radius:10px;box-shadow:0 8px 24px rgba(0,0,0,0.45);z-index:20;"></div></div>';
    const inp = host.querySelector('.cb-i'), lst = host.querySelector('.cb-l'), x = host.querySelector('.cb-x');
    inp.value = o.value || '';
    let vis = [];
    function liste(filtre){
      const f = cdNorm(filtre || '');
      vis = o.items.filter(it => !f || cdNorm(it.label).includes(f));
      lst.innerHTML = vis.map((it, k) => '<div class="cb-o" data-k="' + k + '" style="padding:0.5rem 0.8rem;cursor:pointer;display:flex;justify-content:space-between;gap:0.5rem;border-bottom:1px solid var(--border);"><span>' + escapeHtml(it.label) + '</span><span style="color:var(--text-muted);font-size:0.78rem;">' + escapeHtml(it.sub || '') + '</span></div>').join('') || '<div style="padding:0.6rem 0.8rem;color:var(--text-muted);">Aucun résultat</div>';
      lst.querySelectorAll('.cb-o').forEach(el => {
        el.addEventListener('mouseenter', () => { el.style.background = 'rgba(255,140,0,0.15)'; });
        el.addEventListener('mouseleave', () => { el.style.background = ''; });
        el.addEventListener('mousedown', ev => { ev.preventDefault(); choisir(vis[+el.dataset.k]); });
      });
      lst.style.display = 'block';
    }
    function choisir(it){ if(it){ lst.style.display = 'none'; o.onPick(it.v); } }
    inp.addEventListener('focus', () => { inp.select(); liste(''); });
    inp.addEventListener('input', () => liste(inp.value));
    inp.addEventListener('blur', () => { lst.style.display = 'none'; inp.value = o.value || ''; });
    inp.addEventListener('keydown', ev => {
      if(ev.key === 'Enter'){ ev.preventDefault(); if(vis.length) choisir(vis[0]); }
      if(ev.key === 'Escape') inp.blur();
    });
    x.addEventListener('mousedown', ev => { ev.preventDefault(); if(o.value) o.onPick(''); else if(!o.disabled) inp.focus(); });
    if(o.autoOpen) setTimeout(() => inp.focus(), 0);
  }
  function chips(prise){
    const all = tous();
    const apps = [...new Set(all.map(c => c.a))].sort(tri);
    const ms = fa ? [...new Set(all.filter(c => c.a === fa).map(c => c.m))].sort(tri) : [];
    combo(ca, { ph: '1. Type d\'appareil', value: fa, items: apps.map(a => ({ v: a, label: a, sub: all.filter(c => c.a === a).length + ' codes' })),
      autoOpen: prise === 'a', onPick: v => { fa = v; fm = ''; q.value = ''; chips(v ? 'm' : ''); rendre(); } });
    combo(cm, { ph: fa ? '2. Marque' : '2. Marque (choisis d\'abord le type)', value: fm, disabled: !fa,
      items: ms.map(m => ({ v: m, label: m, sub: all.filter(c => c.a === fa && c.m === m).length + ' codes' })),
      autoOpen: prise === 'm', onPick: v => { fm = v; q.value = ''; chips(); rendre(); } });
    q.style.display = (fa && fm) ? '' : 'none';
  }

  function rendre(){
    if(!fa || !fm){ info.textContent = fa ? 'Choisis maintenant la marque.' : 'Choisis un type d\'appareil, puis une marque.'; res.innerHTML = ''; extra.innerHTML = ''; return; }
    const mots = cdNorm(q.value).split(' ').filter(Boolean);
    const trouves = tous().filter(c => {
      if(fa && c.a !== fa) return false;
      if(fm && c.m !== fm) return false;
      if(!mots.length) return true;
      const hay = cdNorm(c.c + ' ' + c.s + ' ' + c.k + ' ' + c.f + ' ' + c.m);
      const code = cdNorm(c.c).replace(/ /g,'');
      return mots.every(w => hay.includes(w) || code.includes(w));
    });
    const qn = cdNorm(q.value).replace(/ /g,'');
    const exact = c => cdNorm(c.c).replace(/ /g,'') === qn ? 1 : 0;
    const nat = (x,y) => x.localeCompare(y,'fr',{numeric:true});
    const mode = 'pert';
    trouves.sort((x,y) => {
      if(mode === 'pert' && qn){ const r = exact(y) - exact(x); if(r) return r; }
      if(mode === 'marque') return nat(x.m,y.m) || nat(x.a,y.a) || nat(x.c,y.c);
      if(mode === 'appareil') return nat(x.a,y.a) || nat(x.m,y.m) || nat(x.c,y.c);
      return nat(x.c,y.c) || nat(x.m,y.m);
    });
    const aff = trouves.slice(0, 80);
    info.textContent = trouves.length + ' résultat' + (trouves.length > 1 ? 's' : '') + (trouves.length > 80 ? ' (80 premiers affichés, affine la recherche)' : '');
    res.innerHTML = aff.map((c, i) =>
      '<div style="border:1px solid var(--border);border-radius:10px;padding:0.6rem 0.8rem;margin-bottom:0.5rem;">' +
        '<div style="display:flex;justify-content:space-between;gap:0.5rem;align-items:flex-start;flex-wrap:wrap;">' +
          '<div><strong style="color:var(--orange);font-size:1.05rem;">' + escapeHtml(c.c) + '</strong> ' +
            '<span style="font-size:0.8rem;color:var(--text-muted);">' + escapeHtml(c.m) + ' · ' + escapeHtml(c.a) + '</span>' +
            (c.p ? badge(c.o ? 'modifié' : 'perso', '#4a8fd6') : '') + (c.v ? badge('à confirmer', '#c9a227') : '') + '</div>' +
          '<div style="display:flex;gap:0.3rem;">' +
            (opts.inserer ? '<button type="button" class="btn btn-outline cd-ins" data-i="' + i + '" style="padding:0.2rem 0.6rem;font-size:0.78rem;">Insérer</button>' : '') +
            '<button type="button" class="btn btn-outline cd-ed" data-i="' + i + '" style="padding:0.2rem 0.6rem;font-size:0.78rem;">Modifier</button>' +
            '<button type="button" class="btn btn-outline cd-del" data-i="' + i + '" title="' + (c.o ? 'Rétablir l\'original' : 'Supprimer') + '" style="padding:0.2rem 0.6rem;font-size:0.78rem;">' + (c.o ? 'Rétablir' : 'Supprimer') + '</button>' +
          '</div>' +
        '</div>' +
        '<div style="margin-top:0.3rem;">' + escapeHtml(c.s) + '</div>' +
        bloc('À contrôler', c.k) +
        '<div style="font-size:0.74rem;color:var(--text-muted);margin-top:0.35rem;">' + escapeHtml(c.f || '') + (c.r ? ' · ' + escapeHtml(c.r) : '') + '</div>' +
      '</div>').join('') || '<div style="color:var(--text-muted);padding:0.5rem;">Aucun code trouvé.</div>';
    res.querySelectorAll('.cd-ins').forEach(b => b.addEventListener('click', () => opts.inserer(aff[+b.dataset.i])));
    res.querySelectorAll('.cd-ed').forEach(b => b.addEventListener('click', () => ouvrirForm(aff[+b.dataset.i])));
    res.querySelectorAll('.cd-del').forEach(b => b.addEventListener('click', async () => {
      const c = aff[+b.dataset.i];
      if(c.o){ if(!confirm('Rétablir le code d\'origine ' + c.c + ' (' + c.m + ') ?')) return; perso.splice(perso.indexOf(c), 1); }
      else if(c.p){ if(!confirm('Supprimer le code ' + c.c + ' (' + c.m + ') ?')) return; perso.splice(perso.indexOf(c), 1); }
      else { if(!confirm('Supprimer le code ' + c.c + ' (' + c.m + ') de la liste ?')) return; perso.push({ o: cle(c), h: 1 }); }
      await cdSauverPerso(); chips(); rendre();
    }));
    let h = '';
    if(fa || fm){
      const ts = d.tests.filter(t => (!fa || t.a === fa) && (!fm || t.m === fm));
      const ns = d.notes.filter(n => (!fa || n.a === fa) && (!fm || n.m === fm));
      if(ts.length || ns.length){
        h = '<details style="margin-bottom:0.8rem;"><summary style="cursor:pointer;color:var(--orange);font-weight:600;">Modes test et notes (' + (ts.length + ns.length) + ')</summary>' +
          ts.map(t => '<div style="border:1px solid var(--border);border-radius:10px;padding:0.6rem 0.8rem;margin-top:0.5rem;"><strong>' + escapeHtml(t.m) + ' · ' + escapeHtml(t.a) + '</strong>' + (t.v ? badge('à confirmer', '#c9a227') : '') +
            ' <span style="font-size:0.8rem;color:var(--text-muted);">' + escapeHtml(t.p) + '</span>' +
            bloc('Entrée', t.e) + bloc('Détail', t.x) + bloc('Étapes', t.d) + bloc('Sortie', t.o) + bloc('Infos', t.i) + '</div>').join('') +
          ns.map(n => '<div style="border:1px solid var(--border);border-radius:10px;padding:0.6rem 0.8rem;margin-top:0.5rem;"><strong>' + escapeHtml(n.m) + ' · ' + escapeHtml(n.a) + '</strong><div style="white-space:pre-wrap;">' + escapeHtml(n.n) + '</div></div>').join('') +
          '</details>';
      }
    }
    extra.innerHTML = h;
  }

  function ouvrirForm(c){
    edit = c || null;
    const all = tous();
    const opt = arr => arr.map(x => '<option value="' + escapeHtml(x) + '">').join('');
    const apps = [...new Set(all.map(x => x.a))].sort(tri), ms = [...new Set(all.map(x => x.m))].sort(tri);
    const v = k => escapeHtml(c ? (c[k] || '') : '');
    form.style.display = 'block';
    form.innerHTML =
      '<div style="font-weight:600;color:var(--orange);margin-bottom:0.5rem;">' + (c ? 'Modifier le code' : 'Nouveau code') + ' <span style="font-weight:400;font-size:0.78rem;color:var(--text-muted);">(tape un nouvel appareil ou une nouvelle marque pour la créer)</span></div>' +
      '<div style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:0.5rem;">' +
        '<input class="cf-a" list="cf-apps" placeholder="Type d\'appareil" value="' + (c ? v('a') : escapeHtml(fa)) + '"><datalist id="cf-apps">' + opt(apps) + '</datalist>' +
        '<input class="cf-m" list="cf-ms" placeholder="Marque" value="' + (c ? v('m') : escapeHtml(fm)) + '"><datalist id="cf-ms">' + opt(ms) + '</datalist>' +
        '<input class="cf-c" placeholder="Code (ex : E24)" value="' + v('c') + '">' +
      '</div>' +
      '<input class="cf-s" placeholder="Signification" style="width:100%;margin-top:0.5rem;" value="' + v('s') + '">' +
      '<input class="cf-f" placeholder="Modèles / plateforme concernés (optionnel, ex : Dreamspace, AWE…)" style="width:100%;margin-top:0.5rem;" value="' + (c ? v('f') : '') + '">' +
      '<textarea class="cf-k" placeholder="À contrôler (optionnel)" style="width:100%;margin-top:0.5rem;min-height:60px;">' + v('k') + '</textarea>' +
      '<div style="display:flex;gap:0.5rem;margin-top:0.5rem;"><button type="button" class="btn btn-primary cf-ok">Enregistrer</button><button type="button" class="btn btn-outline cf-no">Annuler</button></div>';
    form.querySelector('.cf-no').addEventListener('click', () => { form.style.display = 'none'; edit = null; });
    form.querySelector('.cf-ok').addEventListener('click', async () => {
      const g = k => form.querySelector('.cf-' + k).value.trim();
      if(!g('a') || !g('m') || !g('c') || !g('s')){ showToast('Appareil, marque, code et signification sont requis', true); return; }
      const nom = (val, liste) => liste.find(x => cdNorm(x) === cdNorm(val)) || val; // réutilise l'orthographe existante
      const a = nom(g('a'), [...new Set(tous().map(x => x.a))]), m = nom(g('m'), [...new Set(tous().map(x => x.m))]);
      const e = { a, m, c: g('c'), s: g('s'), k: g('k'), f: g('f') || 'Perso', r: edit && edit.r ? edit.r : 'Perso', v: 0, p: 1 };
      if(edit && perso.includes(edit)){ if(edit.o) e.o = edit.o; perso[perso.indexOf(edit)] = e; }
      else { if(edit) e.o = cle(edit); perso.push(e); }
      form.style.display = 'none'; edit = null;
      fa = a; fm = m; q.value = '';
      await cdSauverPerso();
      chips(); rendre(); showToast('Code enregistré');
    });
    form.querySelector(c ? '.cf-s' : '.cf-' + (fa ? (fm ? 'c' : 'm') : 'a')).focus();
  }

  root.querySelector('.cd-add').addEventListener('click', () => ouvrirForm(null));
  q.addEventListener('input', rendre);
  if(opts.appareil){ const ap = cdAppareilDe(opts.appareil); if(ap) fa = ap; }
  if(opts.marque){
    const mn = cdNorm(opts.marque);
    const o = tous().find(x => cdNorm(x.m) === mn && (!fa || x.a === fa));
    if(o) fm = o.m;
  }
  chips(); rendre();
  if(!opts.inserer) q.focus();
}

(function(){
  const btn = document.getElementById('f-codes-btn');
  const modal = document.getElementById('codes-modal');
  if(!btn || !modal) return;
  const fermer = () => { modal.style.display = 'none'; };
  document.getElementById('codes-modal-close').addEventListener('click', fermer);
  modal.addEventListener('click', e => { if(e.target === modal) fermer(); });
  btn.addEventListener('click', () => {
    modal.style.display = 'flex';
    cdInit(document.getElementById('codes-modal-root'), {
      appareil: document.getElementById('f-appareil').value,
      marque: document.getElementById('f-marque').value,
      inserer: c => {
        const ta = document.getElementById('f-diagnostic');
        let t = 'Code défaut ' + c.c + ' : ' + c.s + '.';
        if(c.k) t += ' À contrôler : ' + c.k;
        ta.value = (ta.value.trim() ? ta.value.trim() + '\n' : '') + t;
        ta.dispatchEvent(new Event('input', { bubbles: true }));
        fermer();
      }
    });
  });
})();


// ==================== V2 : MA JOURNÉE (écran d'accueil, lecture seule) ====================
function v2IsoToday(){
  const d = new Date();
  return d.getFullYear() + '-' + String(d.getMonth()+1).padStart(2,'0') + '-' + String(d.getDate()).padStart(2,'0');
}
function v2Adresse(r){ return [separerComplementAdresse(r.adresse).rue, r.cp, r.ville].filter(Boolean).join(' '); }

async function renderJournee(){
  const root = document.getElementById('journee-root');
  if(!root) return;
  root.innerHTML = '<div class="empty">Chargement…</div>';
  try{ agendaRdvs = await loadAgendaFromSupabase(); }catch(e){}
  let deps = [];
  try{ deps = await loadDepots(); }catch(e){}

  const today = v2IsoToday();
  const jour = (agendaRdvs || []).filter(r => r.date === today && r.statut !== 'annule');
  const ordre = r => (r.creneau === 'matin' ? 0 : 1);
  jour.sort((a,b) => ordre(a) - ordre(b));
  const prochain = jour.find(r => r.statut !== 'effectue');
  const autres = jour.filter(r => r !== prochain);

  const nbDevis = (typeof devisLight !== 'undefined' ? devisLight : []).filter(d => d.statut_client === 'en_attente').length;
  const nbDevisAFaire = (typeof reports !== 'undefined' ? reports : []).filter(r => devisAFaire(r)).length;
  const nbImpayes = (function(){ try{
    const ids = new Set();
    (typeof reports !== 'undefined' ? reports : []).forEach(r => { if(r.statut !== 'archivé' && !r._isDraft && estEnRetardPaiement(r)) ids.add(r.dossier_id || ('solo_' + (r.app_id||r.id))); });
    return ids.size; }catch(e){ return 0; } })();
  const nbDepots = deps.filter(d => d.statut !== 'recupere' && d.statut !== 'abandonne').length;

  const nom = r => escapeHtml([r.prenom, r.nom].filter(Boolean).join(' ') || '—');
  const creneau = r => r.creneau === 'matin' ? 'Matin' : 'Après-midi';
  const jourTxt = new Date().toLocaleDateString('fr-FR', {weekday:'long', day:'numeric', month:'long'});

  const nbPieces = (typeof reports !== 'undefined' ? reports : []).filter(r => r && r.piece_recue && !r.piece_posee && r.statut !== 'Terminée').length;
  const nbDepotsJ = deps.filter(d => d.statut !== 'recupere' && d.statut !== 'abandonne').length;
  const titreJ = document.getElementById('v2-head-sub');
  if(titreJ) titreJ.textContent = jourTxt.charAt(0).toUpperCase() + jourTxt.slice(1) + ' · ' + jour.length + ' RDV' + (nbDepotsJ ? ' · ' + nbDepotsJ + ' en dépôt' : '');
  const ico = {
    tel: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M5 4h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 13l5 2v4a2 2 0 0 1-2 2A16 16 0 0 1 3 6a2 2 0 0 1 2-2z"/></svg>',
    nav: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 11l18-8-8 18-2-8z"/></svg>',
    doc: '<svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M6 3h9l4 4v14H6z"/><path d="M9 12h7M9 16h7"/></svg>'
  };
  let html = '<div class="hj">';
  if(!jour.length){
    html += '<div class="hj-vide">Aucun rendez-vous aujourd\'hui.</div>';
  }
  if(prochain){
    const tel = (prochain.tel || '').replace(/\s+/g,'');
    const itin = 'https://www.google.com/maps/dir/?api=1&destination=' + encodeURIComponent(v2Adresse(prochain));
    html += `<div class="hj-next">
      <div class="hj-next-top"><span class="hj-pill">PROCHAIN · ${creneau(prochain).toUpperCase()}</span><span class="hj-muted">${escapeHtml(prochain.ville || '')}</span></div>
      <div class="hj-next-title">${escapeHtml([prochain.appareil, prochain.marque, prochain.modele].filter(Boolean).join(' ') || 'Appareil')}</div>
      <div class="hj-muted hj-next-sub">${nom(prochain)}${prochain.panne ? ' · ' + escapeHtml(prochain.panne) : ''}${prochain.is_sav ? ' · SAV' : ''}</div>
      <div class="hj-actions">
        ${tel ? `<a class="hj-act hj-act-dark" href="tel:${escapeHtml(tel)}">${ico.tel}Appeler</a>` : '<span></span>'}
        <a class="hj-act hj-act-blue" href="${itin}" target="_blank" rel="noopener">${ico.nav}Itinéraire</a>
        <button class="hj-act hj-act-orange" data-j-rdv="${escapeHtml(prochain.app_id)}">${ico.doc}Dossier</button>
      </div>
    </div>`;
  }
  if(autres.length){
    html += '<div class="hj-list">' + autres.map(r => `
      <div class="hj-row${r.statut==='effectue' ? ' hj-done' : ''}" data-j-rdv="${escapeHtml(r.app_id)}">
        <div class="hj-row-time">${creneau(r) === 'Matin' ? 'Matin' : 'Ap.-midi'}</div>
        <div class="hj-row-main"><div class="hj-row-title">${escapeHtml([r.appareil, r.marque].filter(Boolean).join(' ') || 'Appareil')}</div><div class="hj-muted">${nom(r)}${r.ville ? ' · ' + escapeHtml(r.ville) : ''}</div></div>
        ${r.statut==='effectue' ? '<div class="hj-muted">Effectué</div>' : ''}
      </div>`).join('') + '</div>';
  }
  const tuile = (n, label, action, vue, couleur) => `<button class="hj-tile" data-j-go="${vue}">
      <span class="hj-num" style="color:${couleur}">${n}</span>
      <span class="hj-tile-l">${label}<br><span class="hj-tile-a">${action}</span></span></button>`;
  html += `<div class="hj-h">À faire</div>
    <div class="hj-grid">
      ${nbDevisAFaire ? tuile(nbDevisAFaire, 'Devis à faire', 'Créer le devis', 'devis-a-faire', '#f5a623') : ''}
      ${tuile(nbDevis, 'Devis sans réponse', 'Relancer', 'relance-devis', '#1a73c8')}
      ${tuile(nbImpayes, 'Factures impayées (&gt; 15 j)', 'Voir les dossiers', 'list', '#b3261e')}
      ${tuile(nbPieces, 'Pièces arrivées', 'Planifier la pose', 'list', '#1e7a4c')}
      ${tuile(nbDepots, 'Appareils en dépôt', 'Voir les dépôts', 'depot', 'var(--hj-ink)')}
    </div></div>`;

  try{
    const nvx = agendaRdvs.filter(r => !r.vu && r.statut !== 'annule' && r.statut !== 'effectue');
    if(nvx.length){
      html = `<button class="hj-newrdv" data-j-go="agenda"><span class="hj-newrdv-n">${nvx.length}</span><span><b>${nvx.length > 1 ? 'Nouveaux rendez-vous' : 'Nouveau rendez-vous'}</b><br><small>${nvx.slice(0,3).map(r => escapeHtml(((r.prenom||'') + ' ' + (r.nom||'')).trim() + (r.appareil ? ' · ' + r.appareil : ''))).join(' — ')}${nvx.length > 3 ? '…' : ''}</small></span></button>` + html;
    }
  }catch(e){}
  root.innerHTML = html;
  root.querySelectorAll('[data-j-rdv]').forEach(el => el.addEventListener('click', () => showAgendaDetail(el.dataset.jRdv)));
  root.querySelectorAll('[data-j-go]').forEach(el => el.addEventListener('click', () => {
    if(el.dataset.jGo === 'relance-devis'){ v2RelanceDevis(); return; }
    if(el.dataset.jGo === 'devis-a-faire'){ v2ListeDevisAFaire(); return; }
    if(el.dataset.jGo === 'list' && /impay/i.test(el.textContent)){ window._ouvrirImpayes = true; const sb2 = document.getElementById('search-input'); if(sb2) sb2.value = ''; }
    const t = document.querySelector('.tab-btn[data-view="' + el.dataset.jGo + '"]');
    if(t) t.click(); else showView(el.dataset.jGo);
    if(window._ouvrirImpayes){ try{ renderList(); }catch(e){} }
  }));
}
document.getElementById('tab-journee').addEventListener('click', () => { showView('journee'); renderJournee(); });

// ==================== EN-TÊTE FAÇON MAQUETTE ====================
(function(){
  const h = document.querySelector('header');
  if(!h || document.getElementById('v2-head-title')) return;
  const bloc = document.createElement('div');
  bloc.id = 'v2-head-extra';
  bloc.innerHTML = '<h1 id="v2-head-title">Ma journée</h1><div id="v2-head-sub"></div>';
  h.appendChild(bloc);
  const pill = document.createElement('div');
  pill.id = 'v2-status';
  pill.innerHTML = '<span class="dot"></span><span id="v2-status-t">En ligne</span>';
  h.appendChild(pill);
  const info = {
    journee:['Ma journée',''], agenda:['Agenda','Rendez-vous, créneaux et capacité'],
    list:['Dossiers-clients','Historique, factures, devis et SAV'], depot:['Dépôts',"Appareils laissés à l'atelier"],
    stock:['Stock','Véhicule, commandé et atelier'], clients:['Clients','Coordonnées et historique'],
    stats:['Statistiques','Activité facturée'], codes:['Codes défauts','Recherche par marque et code'],
    parametres:['Paramètres','Agenda, tarifs, thème'], form:['Compte-rendu','Étapes de l\'intervention'], detail:['Dossier','Détail, factures et documents'], plus:['Plus','Tous les outils']
  };
  function maj(){
    const act = document.querySelector('.view.active');
    if(!act) return;
    const v = act.id.replace('view-','');
    let k = v;
    if(v.indexOf('agenda-') === 0) k = 'agenda';
    else if(v === 'nouveau-dossier' || v === 'dossier') k = 'list';
    else if(v.indexOf('depot-') === 0) k = 'depot';
    else if(v.indexOf('stock-') === 0) k = 'stock';
    else if(v.indexOf('client-') === 0) k = 'clients';
    if(!info[k]) return;
    const t = document.getElementById('v2-head-title');
    if(t && t.textContent !== info[k][0]) t.textContent = info[k][0];
    const s = document.getElementById('v2-head-sub');
    if(k !== 'journee' && s && s.textContent !== info[k][1]) s.textContent = info[k][1];
    document.body.dataset.v2g = k;
  }
  new MutationObserver(maj).observe(document.body, {subtree:true, attributes:true, attributeFilter:['class']});
  // masque les titres redondants (déjà dans l'en-tête) quand ils ne contiennent aucun bouton
  ['agenda','list','depot','stock','stats','codes','parametres'].forEach(id => {
    const h2 = document.querySelector('#view-' + id + ' h2');
    if(h2 && !h2.querySelector('button,select,input')) h2.classList.add('v2-hide');
  });
  maj();
  function reseau(){
    const t = document.getElementById('v2-status-t'); if(!t) return;
    t.textContent = (navigator.onLine ? 'En ligne' : 'Hors ligne') + ' · v12';
    document.getElementById('v2-status').classList.toggle('off', !navigator.onLine);
  }
  window.addEventListener('online', reseau); window.addEventListener('offline', reseau); reseau();
  // Déconnexion accessible depuis "Plus"
  const plus = document.querySelector('#view-plus .card > div');
  if(plus){
    const b = document.createElement('button');
    b.className = 'btn btn-outline'; b.style.cssText = 'text-align:left;padding:1rem;grid-column:1 / -1;';
    b.textContent = 'Déconnexion';
    b.addEventListener('click', () => document.getElementById('logout-btn').click());
    plus.appendChild(b);
  }
})();


// ==================== V2 : BARRE DU BAS + PLUS ====================
(function(){
  const nav = document.getElementById('v2-nav');
  if(!nav) return;
  function groupe(viewId){
    const v = (viewId || '').replace('view-','');
    if(v === 'journee') return 'journee';
    if(v === 'agenda' || v.indexOf('agenda-') === 0) return 'agenda';
    if(v === 'list' || v === 'nouveau-dossier' || v === 'dossier') return 'list';
    if(v === 'depot' || v.indexOf('depot-') === 0) return 'depot';
    return 'plus';
  }
  function sync(){
    const act = document.querySelector('.view.active');
    const g = act ? groupe(act.id) : 'journee';
    nav.querySelectorAll('button').forEach(b => b.classList.toggle('on', b.dataset.nav === g));
  }
  nav.querySelectorAll('button').forEach(b => b.addEventListener('click', () => {
    const k = b.dataset.nav;
    if(k === 'plus'){ showView('plus'); sync(); return; }
    const t = document.querySelector('.tab-btn[data-view="' + k + '"]');
    if(t) t.click();
  }));
  document.querySelectorAll('[data-plus]').forEach(b => b.addEventListener('click', () => {
    const t = document.querySelector('.tab-btn[data-view="' + b.dataset.plus + '"]');
    if(t) t.click();
  }));
  new MutationObserver(sync).observe(document.body, {subtree:true, attributes:true, attributeFilter:['class']});
  sync();
})();


// ==================== MENU LATÉRAL (ordinateur) ====================
(function(){
  if(document.getElementById('v2-side')) return;
  const items = [['journee','Ma journée'],['agenda','Agenda'],['list','Dossiers-clients'],['depot','Dépôts'],['stock','Stock'],['clients','Clients'],['stats','Statistiques'],['codes','Codes défauts'],['parametres','Paramètres']];
  const s = document.createElement('aside'); s.id = 'v2-side';
  s.innerHTML = '<div class="lg">CR-TECH</div><button class="nw" id="v2-side-new">+ Nouveau compte-rendu</button>' +
    items.map(i => '<button class="it" data-k="' + i[0] + '">' + i[1] + '</button>').join('') +
    '<div class="sp"></div><button class="lo" id="v2-side-theme"></button><div class="st"><i></i>En ligne · v12</div><button class="lo" id="v2-side-out">Déconnexion</button>';
  document.body.appendChild(s);
  s.querySelectorAll('.it').forEach(b => b.addEventListener('click', () => {
    const t = document.querySelector('.tab-btn[data-view="' + b.dataset.k + '"]');
    if(t) t.click(); else showView(b.dataset.k);
  }));
  document.getElementById('v2-side-new').addEventListener('click', () => { const t = document.getElementById('tab-new'); if(t) t.click(); });
  document.getElementById('v2-side-out').addEventListener('click', () => document.getElementById('logout-btn').click());
  const th = document.getElementById('v2-side-theme');
  const majTh = () => { th.textContent = document.documentElement.classList.contains('dk') ? 'Passer au thème clair' : '☾ Passer au thème sombre'; };
  th.addEventListener('click', () => {
    const sombre = document.documentElement.classList.toggle('dk');
    try{ localStorage.setItem('crtech_theme3', sombre ? 'sombre' : 'clair'); }catch(e){}
    majTh();
    const tb = document.getElementById('theme-toggle'); if(tb) tb.textContent = sombre ? 'Thème : sombre (cliquer pour passer au clair)' : 'Thème : clair (cliquer pour passer au sombre)';
  });
  majTh();
  function sync(){
    const act = document.querySelector('.view.active'); if(!act) return;
    let v = act.id.replace('view-','');
    if(v.indexOf('agenda-') === 0) v = 'agenda';
    else if(v === 'nouveau-dossier' || v === 'dossier' || v === 'detail' || v === 'form') v = 'list';
    else if(v.indexOf('depot-') === 0) v = 'depot';
    else if(v.indexOf('stock-') === 0) v = 'stock';
    else if(v.indexOf('client-') === 0) v = 'clients';
    s.querySelectorAll('.it').forEach(b => b.classList.toggle('on', b.dataset.k === v));
  }
  new MutationObserver(sync).observe(document.body, {subtree:true, attributes:true, attributeFilter:['class']});
  sync();
})();

// ==================== VUE LISTE + DÉTAIL (ordinateur) ====================
(function(){
  const paires = {'detail':'list', 'depot-detail':'depot', 'client-detail':'clients'};
  const orig = showView;
  showView = function(name){
    orig(name);
    const gauche = paires[name];
    document.querySelectorAll('.v2-left,.v2-right').forEach(e => e.classList.remove('v2-left','v2-right'));
    document.body.classList.remove('v2-split');
    if(gauche && window.innerWidth >= 900){
      const l = document.getElementById('view-' + gauche), r = document.getElementById('view-' + name);
      if(l && r){
        l.classList.add('active','v2-left'); r.classList.add('v2-right');
        document.body.classList.add('v2-split');
        const tab = document.querySelector('.tab-btn[data-view="' + gauche + '"]');
        document.querySelectorAll('.tab-btn').forEach(b => b.classList.toggle('active', b === tab));
      }
    }
  };
  new MutationObserver(() => {
    if(!document.body.classList.contains('v2-split')) return;
    const r = document.querySelector('.v2-right');
    if(!r || !r.classList.contains('active')){
      document.querySelectorAll('.v2-left,.v2-right').forEach(e => e.classList.remove('v2-left','v2-right'));
      document.body.classList.remove('v2-split');
    }
  }).observe(document.body, {subtree:true, attributes:true, attributeFilter:['class']});
})();

// ==================== DOSSIER OUVERT SURLIGNÉ DANS LA LISTE (ordinateur) ====================
(function(){
  const LISTES = ['view-list','view-depot','view-clients'];
  let sel = null; // {vue, sig}
  const sigDe = el => (el.innerText || '').split('\n').map(t => t.trim()).filter(Boolean).slice(0, 2).join('|');
  function marquer(){
    LISTES.forEach(id => {
      const v = document.getElementById(id); if(!v) return;
      v.querySelectorAll('.list-item.v2-sel').forEach(e => { if(!sel || sel.vue !== id || sigDe(e) !== sel.sig || !document.body.classList.contains('v2-split')) e.classList.remove('v2-sel'); });
    });
    if(!sel || !document.body.classList.contains('v2-split')) return;
    const v = document.getElementById(sel.vue); if(!v) return;
    v.querySelectorAll('.list-item').forEach(e => { if(!e.classList.contains('v2-sel') && sigDe(e) === sel.sig) e.classList.add('v2-sel'); });
  }
  document.addEventListener('click', ev => {
    const it = ev.target.closest && ev.target.closest('.list-item');
    if(!it) return;
    const v = it.closest('.view'); if(!v || LISTES.indexOf(v.id) < 0) return;
    sel = {vue: v.id, sig: sigDe(it)};
    setTimeout(marquer, 60);
  }, true);
  let t = null;
  new MutationObserver(() => { clearTimeout(t); t = setTimeout(marquer, 40); }).observe(document.body, {subtree:true, childList:true, attributes:true, attributeFilter:['class']});
})();

// ==================== RELANCE DES DEVIS SANS RÉPONSE (message prêt à envoyer) ====================
function v2RelanceDevis(){
  const enAttente = (typeof devisLight !== 'undefined' ? devisLight : []).filter(d => d.statut_client === 'en_attente');
  let m = document.getElementById('v2-relance-modal');
  if(!m){
    m = document.createElement('div'); m.id = 'v2-relance-modal';
    m.style.cssText = 'position:fixed;inset:0;background:rgba(13,27,42,.55);z-index:10060;display:flex;align-items:center;justify-content:center;padding:16px;';
    m.addEventListener('click', e => { if(e.target === m || e.target.closest('[data-rel-close]')) m.style.display = 'none'; });
    document.body.appendChild(m);
  }
  const rap = id => (typeof reports !== 'undefined' ? reports : []).find(r => r.app_id === id || r.id === id);
  const items = enAttente.map(d => {
    const r = rap(d.rapport_app_id) || {};
    const nom = [r.prenom, r.nom].filter(Boolean).join(' ') || 'Client';
    const tel = String(r.tel || '').replace(/\s+/g, '');
    const msg = 'Bonjour ' + (r.prenom || r.nom || '') + ', je reviens vers vous au sujet de votre devis ' + (d.numero || '') + (r.appareil ? ' pour votre ' + r.appareil : '') + '. Souhaitez-vous que je planifie la réparation ? Technik-Home - 07 59 70 54 97';
    const dt = d.date_emission ? new Date(d.date_emission).toLocaleDateString('fr-FR') : '';
    const lien = (txt, href) => href ? '<a href="' + href + '" style="flex:1;text-align:center;text-decoration:none;background:#0d1b2a;color:#fff;border-radius:10px;padding:10px;font-weight:700;font-size:13px;">' + txt + '</a>' : '';
    return '<div style="background:#f4f6f9;border-radius:14px;padding:12px 14px;margin-bottom:10px;">' +
      '<div style="font-weight:700;">' + escapeHtml(nom) + ' <span style="font-weight:400;color:#4a5868;">· ' + escapeHtml(d.numero || '') + (dt ? ' · émis le ' + dt : '') + '</span></div>' +
      '<div style="font-size:13px;color:#4a5868;margin:2px 0 8px;">' + escapeHtml(r.appareil || '') + '</div>' +
      '<div style="display:flex;gap:8px;">' +
      lien('SMS', tel ? 'sms:' + tel + '?&body=' + encodeURIComponent(msg) : '') +
      lien('E-mail', r.email ? 'mailto:' + r.email + '?subject=' + encodeURIComponent('Votre devis ' + (d.numero || '')) + '&body=' + encodeURIComponent(msg) : '') +
      lien('Appeler', tel ? 'tel:' + tel : '') +
      '</div></div>';
  }).join('');
  m.innerHTML = '<div style="background:#fff;color:#0d1b2a;border-radius:20px;padding:20px;max-width:520px;width:100%;max-height:90vh;overflow:auto;">' +
    '<div style="font-size:19px;font-weight:700;margin-bottom:4px;">Devis sans réponse</div>' +
    '<div style="font-size:13px;color:#4a5868;margin-bottom:14px;">Le message est prérempli : tu valides l\'envoi toi-même dans ton application SMS ou e-mail.</div>' +
    (items || '<div style="padding:16px;text-align:center;color:#4a5868;">Aucun devis en attente de réponse.</div>') +
    '<button data-rel-close style="width:100%;margin-top:6px;background:#fff;border:1px solid #c9d2dc;border-radius:12px;padding:12px;font-weight:700;font-family:inherit;cursor:pointer;">Fermer</button></div>';
  m.style.display = 'flex';
}

// Coordonnées : affichées uniquement dans Paramètres
(function(){
  const f = document.querySelector('.footer-note'), v = document.getElementById('view-parametres');
  if(f && v) v.appendChild(f);
})();

// ==================== ALERTE NOUVEAUX RDV (pris depuis le site) ====================
(function(){
  let dejaVus = null;
  let dejaAttente = null;
  function badges(n){
    const cibles = [document.querySelector('#v2-side [data-k="agenda"]'), document.querySelector('#v2-nav [data-nav="agenda"]')];
    cibles.forEach(c => {
      if(!c) return;
      let b = c.querySelector('.v2-badge');
      if(!n){ if(b) b.remove(); return; }
      if(!b){ b = document.createElement('span'); b.className = 'v2-badge'; c.appendChild(b); }
      b.textContent = n > 9 ? '9+' : String(n);
    });
  }
  async function verifier(){
    if(document.hidden || typeof sb === 'undefined' || typeof RDV_TABLE === 'undefined') return;
    try{
      let { data, error } = await sb.from(RDV_TABLE).select('app_id,nom,prenom,appareil,statut,vu,a_confirmer,confirme_le,confirmation_expire').eq('vu', false);
      if(error && /a_confirmer|confirme_le|confirmation_expire/.test(error.message || '')){
        // Script SQL de confirmation pas encore lancé : requête comme avant
        ({ data, error } = await sb.from(RDV_TABLE).select('app_id,nom,prenom,appareil,statut,vu').eq('vu', false));
      }
      if(error || !data) return;
      // Les demandes du site non confirmées restent hors de l'agenda ; tant que le délai court, elles sont signalées à part
      const liste = data.filter(r => r.statut !== 'annule' && r.statut !== 'effectue' && !rdvNonConfirme(r));
      const maintenant = Date.now();
      const attente = data.filter(r => r.statut !== 'annule' && rdvNonConfirme(r) &&
        (!r.confirmation_expire || new Date(r.confirmation_expire).getTime() > maintenant));
      badges(liste.length + attente.length);
      const idsAttente = new Set(attente.map(r => r.app_id));
      if(dejaAttente){
        const nvAttente = attente.filter(r => !dejaAttente.has(r.app_id));
        if(nvAttente.length){
          const r = nvAttente[0];
          showToast('Client en attente de confirmation : ' + (((r.prenom||'') + ' ' + (r.nom||'')).trim() || 'client') + (r.appareil ? ' — ' + r.appareil : '') + (nvAttente.length > 1 ? ' (+' + (nvAttente.length - 1) + ')' : ''));
          try{ if(document.getElementById('view-agenda').classList.contains('active')) renderAgenda(); }catch(e){}
        }
      }
      dejaAttente = idsAttente;
      const ids = new Set(liste.map(r => r.app_id));
      if(dejaVus){
        const nouveaux = liste.filter(r => !dejaVus.has(r.app_id));
        if(nouveaux.length){
          const r = nouveaux[0];
          showToast('Nouveau RDV : ' + (((r.prenom||'') + ' ' + (r.nom||'')).trim() || 'client') + (r.appareil ? ' — ' + r.appareil : '') + (nouveaux.length > 1 ? ' (+' + (nouveaux.length - 1) + ')' : ''));
          try{ if(document.getElementById('view-journee').classList.contains('active')) renderJournee(); }catch(e){}
          try{ if(document.getElementById('view-agenda').classList.contains('active')) renderAgenda(); }catch(e){}
        }
      }
      dejaVus = ids;
    }catch(e){}
  }
  window.v2VerifierNouveauxRdv = verifier;
  setTimeout(verifier, 4000);
  setInterval(verifier, 60000);
  document.addEventListener('visibilitychange', () => { if(!document.hidden) verifier(); });
})();

// ==================== THÈME CLAIR / SOMBRE ====================
(function(){
  const b = document.getElementById('theme-toggle');
  if(!b) return;
  function maj(){
    const clair = !document.documentElement.classList.contains('dk');
    b.textContent = clair ? 'Thème : clair (cliquer pour passer au sombre)' : 'Thème : sombre (cliquer pour passer au clair)';
  }
  b.addEventListener('click', () => {
    const sombre = document.documentElement.classList.toggle('dk');
    try{ localStorage.setItem('crtech_theme3', sombre ? 'sombre' : 'clair'); }catch(e){}
    maj();
  });
  maj();
})();


// ==================== HISTORIQUE CLIENT (lecture seule) ====================
function v2NormTel(t){ return String(t || '').replace(/\D/g, ''); }
function v2MemeClient(a, b){
  if(a.client_id && b.client_id) return a.client_id === b.client_id;
  const ta = v2NormTel(a.tel), tb = v2NormTel(b.tel);
  if(ta.length >= 8 && ta === tb) return true;
  const ea = String(a.email || '').toLowerCase();
  if(ea && ea === String(b.email || '').toLowerCase()) return true;
  const na = ((a.prenom || '') + ' ' + (a.nom || '')).trim().toLowerCase();
  const nb = ((b.prenom || '') + ' ' + (b.nom || '')).trim().toLowerCase();
  return na.length > 2 && na === nb;
}
function v2Historique(r, c){
  if(!c || !r) return;
  c.querySelectorAll('.v2-hist').forEach(e => e.remove());
  const autres = (typeof reports !== 'undefined' ? reports : []).filter(x => x !== r && x.id !== r.id && v2MemeClient(r, x));
  if(!autres.length) return;
  const termines = autres.filter(x => ['Terminée','archivé'].includes(x.statut) && !x.is_sav).length;
  const impayes = autres.filter(x => { try{ return estEnRetardPaiement(x); }catch(e){ return false; } }).length;
  const sav = autres.filter(x => x.is_sav && !['Terminée','archivé'].includes(x.statut)).length;
  const recents = autres.slice().sort((p, q) => String(q.date || '').localeCompare(String(p.date || ''))).slice(0, 3);
  const stat = (n, l, col) => `<div><div style="font-family:'Bebas Neue',sans-serif;font-size:1.8rem;line-height:1;color:${col};">${n}</div><div style="font-size:0.75rem;color:var(--text-muted);">${l}</div></div>`;
  const lignes = recents.map(x => `<div style="font-size:0.82rem;color:var(--text-muted);">${x.date ? new Date(x.date).toLocaleDateString('fr-FR') : ''} · ${escapeHtml([x.appareil, x.marque].filter(Boolean).join(' '))} · ${escapeHtml(STATUT_LABELS[x.statut] || x.statut || '')}</div>`).join('');
  const html = `<div class="v2-hist" style="background:rgba(26,115,200,0.07);border:1px solid rgba(26,115,200,0.3);border-radius:12px;padding:0.9rem 1rem;margin:0.8rem 0;">
    <div style="font-size:0.72rem;font-weight:700;letter-spacing:0.06em;color:var(--text-muted);margin-bottom:0.5rem;">HISTORIQUE DU CLIENT</div>
    <div style="display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:0.6rem;margin-bottom:0.6rem;">${stat(termines, 'appareils réparés', 'var(--text-light)')}${stat(impayes, 'impayé' + (impayes > 1 ? 's' : ''), impayes ? 'var(--red)' : 'var(--green)')}${stat(sav, 'SAV en cours', sav ? '#8a5600' : 'var(--text-light)')}</div>
    ${lignes}</div>`;
  c.insertAdjacentHTML('afterbegin', html);
}
(function(){
  const _rdc = renderDetailContent;
  renderDetailContent = function(r, container){
    const res = _rdc.apply(this, arguments);
    try{ v2Historique(r, container || document.getElementById('detail-content')); }catch(e){ console.error('Historique client :', e); }
    return res;
  };
})();

// ==================== FICHE DOSSIER EN ONGLETS (Suivi / Client / Appareil / Facture) ====================
// Couche additive : les blocs existants sont simplement regroupés (leurs champs, identifiants et écouteurs sont conservés).
function v2DetailChipsDepuisSelect(sel){
  if(!sel || sel.dataset.v2chips) return;
  if(sel.options.length > 7) return;
  sel.dataset.v2chips = '1';
  const box = document.createElement('div');
  box.className = 'v2-chips v2-chipsel';
  const emo = /[\u{1F300}-\u{1FAFF}\u2300-\u23FF\u2600-\u27BF\u2B00-\u2BFF]\uFE0F?\s*/gu;
  function maj(){
    box.innerHTML = [...sel.options].map(o => `<button type="button" class="v2-chip${o.value === sel.value ? ' on' : ''}" data-v="${escapeHtml(o.value)}">${escapeHtml(o.textContent.replace(emo, '').trim())}</button>`).join('');
  }
  box.addEventListener('click', e => {
    const b = e.target.closest('[data-v]'); if(!b) return;
    sel.value = b.dataset.v;
    sel.dispatchEvent(new Event('input', { bubbles: true }));
    sel.dispatchEvent(new Event('change', { bubbles: true }));
    maj();
  });
  sel.addEventListener('change', maj);
  sel.style.display = 'none';
  sel.insertAdjacentElement('afterend', box);
  maj();
}
function v2DetailOptions(c){
  const premiere = c.querySelector('#quick-exclu-impaye')?.closest('.checkbox-row');
  const actions = c.querySelector('#quick-update-btn')?.closest('.actions');
  if(!premiere || !actions || premiere.parentNode !== actions.parentNode) return;
  const corps = document.createElement('div');
  corps.className = 'v2-opts-body';
  corps.style.display = 'none';
  const lot = [];
  for(let n = premiere; n && n !== actions; n = n.nextElementSibling) lot.push(n);
  const tog = document.createElement('button');
  tog.type = 'button';
  tog.className = 'v2-opts-toggle';
  premiere.parentNode.insertBefore(tog, premiere);
  premiere.parentNode.insertBefore(corps, premiere);
  lot.forEach(n => corps.appendChild(n));
  function maj(){
    const nb = corps.querySelectorAll('input[type=checkbox]:checked').length;
    const ouvert = corps.style.display !== 'none';
    tog.innerHTML = `<span>Options du dossier${nb ? ' · ' + nb + ' active' + (nb > 1 ? 's' : '') : ''}</span><span>${ouvert ? 'Fermer' : 'Ouvrir'}</span>`;
    tog.setAttribute('aria-expanded', ouvert ? 'true' : 'false');
  }
  tog.addEventListener('click', () => { corps.style.display = corps.style.display === 'none' ? '' : 'none'; maj(); });
  corps.addEventListener('change', maj);
  maj();
}
// Boutons statiques de la fiche (hors #detail-content) : remis à l'abri avant chaque rendu, puis rangés dans les onglets
const V2_BTN_IDS = ['detail-pose-piece-btn', 'detail-rdv-pose-btn', 'detail-documents-btn', 'detail-email-btn'];
function v2DetailRescue(){
  const holder = document.getElementById('v2-holder');
  if(!holder) return;
  if(window._v2Obs){ window._v2Obs.forEach(o => o.disconnect()); window._v2Obs = []; }
  V2_BTN_IDS.forEach(id => { const b = document.getElementById(id); if(b) holder.appendChild(b); });
}
function v2DetailRestoreSecours(){
  const grille = document.getElementById('detail-edit')?.parentNode;
  const extra = document.getElementById('detail-extra-actions');
  ['detail-documents-btn', 'detail-email-btn'].forEach(id => { const b = document.getElementById(id); if(b && grille) grille.appendChild(b); });
  const p = document.getElementById('detail-pose-piece-btn'); if(p && extra) extra.parentNode.insertBefore(p, extra);
  const q = document.getElementById('detail-rdv-pose-btn'); if(q && extra) extra.appendChild(q);
  if(extra) extra.style.display = '';
}
function v2Surveiller(zone, refresh){
  const o = new MutationObserver(refresh);
  o.observe(zone, { attributes: true, subtree: true, attributeFilter: ['style'] });
  (window._v2Obs = window._v2Obs || []).push(o);
  refresh();
}
function v2DetailOnglets(r, container){
  if(container) return;
  const c = document.getElementById('detail-content');
  if(!c || !r || c.querySelector('.v2-dtabs')) return;
  const kids = [...c.children];
  const panes = { suivi: [], client: [], appareil: [], facture: [] };
  let apresClient = false;
  kids.forEach(el => {
    const h3 = el.matches('.detail-section') ? el.querySelector(':scope > h3') : null;
    const t = h3 ? h3.textContent.trim() : '';
    let k;
    if(el.classList.contains('v2-hist') || t === 'Client') k = 'client';
    else if(t === 'Appareil' || t === 'Plaque signalétique' || t === 'Diagnostic & intervention' || /^Pièce/.test(t) || /^Photos/.test(t)) k = 'appareil';
    else if(t === 'Facturation' || t === 'Notes' || t === 'Signature client' || /^Complément/.test(t)) k = 'facture';
    else if(t === 'Suivi du dossier') k = 'suivi';
    else k = apresClient ? 'facture' : 'suivi';
    if(t === 'Client') apresClient = true;
    panes[k].push(el);
  });
  const defs = [['suivi', 'Suivi'], ['client', 'Client'], ['appareil', 'Appareil'], ['facture', 'Facture']];
  const id = r.app_id || r.id;
  const tabs = document.createElement('div');
  tabs.className = 'v2-dtabs';
  tabs.setAttribute('role', 'tablist');
  tabs.innerHTML = defs.map(d => `<button type="button" class="v2-dtab" role="tab" data-t="${d[0]}">${d[1]}</button>`).join('');
  c.appendChild(tabs);
  const elems = {};
  defs.forEach(d => {
    const p = document.createElement('div');
    p.className = 'v2-dpane';
    p.dataset.p = d[0];
    panes[d[0]].forEach(el => p.appendChild(el));
    c.appendChild(p);
    elems[d[0]] = p;
  });

  // --- Suivi : une carte « Pièce commandée » qui regroupe le suivi, la réception en stock, Poser la pièce et RDV pose pièce
  ['quick-statut', 'quick-paiement', 'quick-piece-suivi', 'quick-type-client'].forEach(i => v2DetailChipsDepuisSelect(c.querySelector('#' + i)));
  const champPiece = c.querySelector('#quick-piece-suivi')?.closest('.field');
  const stockBtns = ['quick-piece-recue-stock-btn', 'quick-piece-devis-stock-btn'].map(i => c.querySelector('#' + i)).filter(Boolean);
  const poseBtn = document.getElementById('detail-pose-piece-btn');
  const rdvBtn = document.getElementById('detail-rdv-pose-btn');
  const carte = document.createElement('div');
  carte.className = 'v2-pose-card';
  carte.innerHTML = '<div class="v2-pose-titre">Pièce commandée</div>';
  if(champPiece){ champPiece.style.marginTop = '0'; carte.appendChild(champPiece); }
  stockBtns.forEach(b => { b.classList.add('v2-lien'); b.style.cssText = ''; carte.appendChild(b); });
  const rangee = document.createElement('div');
  rangee.className = 'v2-pose-row';
  if(poseBtn) rangee.appendChild(poseBtn);
  if(rdvBtn) rangee.appendChild(rdvBtn);
  carte.appendChild(rangee);
  const sectionSuivi = elems.suivi.querySelector('.detail-section');
  if(sectionSuivi){
    const h = sectionSuivi.querySelector(':scope > h3');
    if(h) h.insertAdjacentElement('afterend', carte); else sectionSuivi.prepend(carte);
  } else elems.suivi.prepend(carte);
  v2Surveiller(carte, () => {
    const visibles = [poseBtn, rdvBtn].some(b => b && b.style.display !== 'none');
    rangee.style.display = visibles ? '' : 'none';
    carte.style.display = (visibles || champPiece || stockBtns.length) ? '' : 'none';
  });

  // --- Facture : Documents et Envoyer CR + Facture au même endroit que la facturation
  const docBtn = document.getElementById('detail-documents-btn');
  const mailBtn = document.getElementById('detail-email-btn');
  const rangeeFact = document.createElement('div');
  rangeeFact.className = 'v2-fact-row';
  if(docBtn) rangeeFact.appendChild(docBtn);
  if(mailBtn) rangeeFact.appendChild(mailBtn);
  elems.facture.prepend(rangeeFact);

  // --- Client : numéro et adresse deviennent des liens (plus de boutons Waze / Copier adresse)
  const addr = `${r.adresse||''} ${r.cp||''} ${r.ville||''}`.trim();
  const clientPane = elems.client;
  clientPane.querySelectorAll('.btn').forEach(b => {
    if(/openWaze|copyAddr/.test(b.getAttribute('onclick') || '')) b.parentNode && b.parentNode.remove();
  });
  if(addr){
    const ligne = [...clientPane.querySelectorAll('.detail-row')].find(x => /^Adresse/.test(x.querySelector('.dlabel')?.textContent || ''));
    const val = ligne && ligne.querySelector('.dvalue');
    if(val){ val.classList.add('v2-lien-adresse'); val.setAttribute('role', 'link'); val.tabIndex = 0; val.addEventListener('click', () => openWaze(addr)); val.addEventListener('keydown', e => { if(e.key === 'Enter') openWaze(addr); });
      const cp = document.createElement('button'); cp.type = 'button'; cp.className = 'btn btn-outline v2-copier'; cp.textContent = 'Copier';
      cp.addEventListener('click', e => { e.stopPropagation(); copyAddr(`${r.adresse||''}${r.adresse2 ? ', ' + r.adresse2 : ''} ${r.cp||''} ${r.ville||''}`.trim()); });
      const wz = document.createElement('button'); wz.type = 'button'; wz.className = 'btn btn-outline v2-copier v2-waze'; v2WazeContenu(wz);
      wz.addEventListener('click', e => { e.stopPropagation(); openWaze(addr); });
      val.insertAdjacentElement('afterend', cp); cp.insertAdjacentElement('beforebegin', wz); }
  }

  function montrer(n){
    window._v2DetTab = { id, tab: n };
    defs.forEach(d => {
      elems[d[0]].style.display = d[0] === n ? '' : 'none';
      const b = tabs.querySelector(`[data-t="${d[0]}"]`);
      b.classList.toggle('on', d[0] === n);
      b.setAttribute('aria-selected', d[0] === n ? 'true' : 'false');
    });
  }
  tabs.addEventListener('click', e => { const b = e.target.closest('[data-t]'); if(b) montrer(b.dataset.t); });
  v2DetailOptions(c);
  const memo = window._v2DetTab;
  montrer(memo && memo.id === id && elems[memo.tab] ? memo.tab : 'suivi');
  const extra = document.getElementById('detail-extra-actions'); if(extra) extra.style.display = 'none';
}
(function(){
  const _rdc2 = renderDetailContent;
  renderDetailContent = function(r, container){
    if(!container) v2DetailRescue();
    const res = _rdc2.apply(this, arguments);
    try{ v2DetailOnglets(r, container); }
    catch(e){ console.error('Fiche en onglets :', e); if(!container) v2DetailRestoreSecours(); }
    return res;
  };
})();
// « Copier l'adresse » : dans le menu ⋯
document.getElementById('detail-copy-addr-btn')?.addEventListener('click', () => {
  const r = currentDetailReport; if(!r) return;
  copyAddr(`${r.adresse||''}${r.adresse2 ? ', ' + r.adresse2 : ''} ${r.cp||''} ${r.ville||''}`.trim());
});

// ==================== FICHE RDV : une action principale, menu « Plus », cartes (piste A) ====================
// Les boutons existants sont conservés (mêmes identifiants et mêmes écouteurs) : on les range seulement ailleurs.
(function(){
  const v = document.getElementById('view-agenda-detail');
  if(!v) return;
  const card = v.querySelector('.card');
  const topRow = card.children[0];
  const row1 = card.children[1];
  const row2 = card.children[2];
  const g = id => document.getElementById(id);
  const arrivee = g('agenda-detail-sms-arrival-btn');
  if(!topRow || !row1 || !row2 || !arrivee) return;
  topRow.style.position = 'relative';
  const plus = document.createElement('button');
  plus.type = 'button'; plus.id = 'v2-rdv-plus'; plus.className = 'btn btn-outline';
  plus.style.cssText = 'padding:0.45rem 0.9rem;font-size:0.88rem;';
  plus.textContent = 'Plus';
  plus.setAttribute('aria-expanded', 'false');
  const menu = document.createElement('div');
  menu.id = 'v2-rdv-menu';
  ['agenda-detail-edit-btn', 'agenda-detail-sms-avis', 'agenda-detail-done-btn', 'agenda-detail-absent-btn', 'agenda-detail-cancel-btn', 'agenda-detail-delete-btn']
    .forEach(id => { const b = g(id); if(b) menu.appendChild(b); });
  const copie = document.createElement('button');
  copie.type = 'button'; copie.className = 'btn btn-outline'; copie.textContent = "Copier l'adresse";
  copie.addEventListener('click', () => {
    const r = currentAgendaRdv; if(!r) return;
    copyAddr(`${r.adresse || ''}${r.adresse2 ? ', ' + r.adresse2 : ''} ${r.cp || ''} ${r.ville || ''}`.trim());
  });
  menu.insertBefore(copie, menu.firstChild);
  topRow.appendChild(plus);
  topRow.appendChild(menu);
  plus.addEventListener('click', e => { e.stopPropagation(); const on = menu.classList.toggle('on'); plus.setAttribute('aria-expanded', on ? 'true' : 'false'); });
  document.addEventListener('click', () => { menu.classList.remove('on'); plus.setAttribute('aria-expanded', 'false'); });
  // En-tête (nom, statut, date) et bouton principal
  const head = document.createElement('div');
  head.id = 'v2-rdv-head';
  card.insertBefore(head, row1);
  row2.id = 'v2-rdv-main';
  row2.insertBefore(arrivee, row2.firstChild);
  arrivee.className = 'btn btn-primary';
  arrivee.style.cssText = 'flex:1;min-width:200px;';
  row1.remove();
  const skip = document.createElement('button');
  skip.type = 'button'; skip.id = 'v2-rdv-skip'; skip.className = 'v2-lien-btn';
  skip.textContent = 'Passer directement au compte-rendu';
  skip.addEventListener('click', () => g('agenda-detail-create-cr').click());
  card.insertBefore(skip, g('agenda-detail-content'));
  arrivee.addEventListener('click', () => {
    const r = currentAgendaRdv; if(!r) return;
    // Le bouton ne change qu'une fois le SMS réellement validé (voir sendSmsArrival)
  });
})();

function v2SansPicto(b){
  if(b && !b.children.length) b.textContent = b.textContent.replace(/^[^\wÀ-ÿ]+/, '').trim();
}
function v2WazeContenu(btn){
  const logo = (typeof _agendaConfigCache !== 'undefined' && _agendaConfigCache && _agendaConfigCache.logoWaze) || '';
  if(logo){
    const im = document.createElement('img'); im.src = logo; im.alt = ''; im.style.cssText = 'width:18px;height:18px;object-fit:contain;vertical-align:-4px;margin-right:0.35rem;';
    btn.appendChild(im);
  }
  btn.appendChild(document.createTextNode('Waze'));
}
function v2RdvAgencer(){
  const r = currentAgendaRdv;
  const g = id => document.getElementById(id);
  if(!r || !g('v2-rdv-head')) return;
  ['agenda-detail-sms-arrival-btn', 'agenda-detail-sms-avis', 'agenda-detail-edit-btn', 'agenda-detail-cancel-btn', 'agenda-detail-absent-btn', 'agenda-detail-done-btn', 'agenda-detail-create-cr', 'agenda-detail-resume-cr', 'agenda-detail-view-cr', 'agenda-detail-delete-btn'].forEach(id => v2SansPicto(g(id)));
  // En-tête
  const typeLab = { pose_piece: 'Pose pièce', diagnostic: 'Diagnostic', sav: 'SAV' }[r.type_rdv] || 'Diagnostic';
  const st = r.statut === 'effectue' ? ['green', 'Effectué'] : r.statut === 'annule' ? ['red', 'Annulé'] : r.statut === 'absent' ? ['red', 'Client absent'] : ['orange', 'En attente'];
  g('v2-rdv-head').innerHTML =
    `<div class="detail-title" style="margin:0;">${escapeHtml(`${r.prenom || ''} ${r.nom || ''}`.trim() || 'Client')}</div>` +
    `<div class="detail-sub">${escapeHtml([dateFrLong(r.date), RDV_SLOT_LABELS[r.creneau] || r.creneau, typeLab].filter(Boolean).join(' · '))}</div>` +
    `<span class="badge ${st[0]}" style="margin-top:0.4rem;display:inline-block;">${st[1]}</span>`;
  // Bouton principal selon l'avancement
  const linked = !!r._linkedReportFound;
  const arrivee = g('agenda-detail-sms-arrival-btn'), creer = g('agenda-detail-create-cr'), voir = g('agenda-detail-view-cr');
  const arrive = !!(window._v2Arrive && window._v2Arrive[r.app_id]);
  const clos = r.statut === 'annule' || r.statut === 'absent';
  const montrerArrivee = !clos && !linked && r.statut !== 'effectue' && !arrive;
  arrivee.style.display = montrerArrivee ? 'inline-flex' : 'none';
  if(clos || linked) creer.style.display = 'none';
  else creer.style.display = montrerArrivee ? 'none' : 'inline-flex';
  if(clos) voir.style.display = linked ? 'inline-flex' : 'none';
  g('v2-rdv-skip').style.display = montrerArrivee ? 'block' : 'none';
  // Cartes
  const cont = g('agenda-detail-content');
  if(!cont || cont.querySelector('.v2-rdv-card')) return;
  const lignes = {};
  [...cont.children].forEach(el => {
    if(el.querySelector('.btn[onclick*="openWaze"], .btn[onclick*="copyAddr"]')){ el.remove(); return; }
    const lab = el.firstElementChild && el.firstElementChild.textContent.trim();
    if(lab && el.children.length === 2) lignes[lab] = el;
  });
  ['Statut', 'Date', 'Créneau', 'Type', 'Client'].forEach(k => { if(lignes[k]) lignes[k].remove(); });
  // Adresse : lien Waze sur l'adresse « propre », complément affiché à part
  const sep = separerComplementAdresse(r.adresse);
  const compl = [sep.complement, r.adresse2].filter(Boolean).join(' — ');
  const adrLigne = lignes['Adresse'];
  if(adrLigne){
    const val = adrLigne.children[1];
    const propre = [sep.rue, [r.cp, r.ville].filter(Boolean).join(' ')].filter(Boolean).join(', ');
    val.innerHTML = '<a href="#" class="v2-lien-adresse" role="link">' + escapeHtml(propre) + '</a>';
    val.firstChild.addEventListener('click', e => { e.preventDefault(); openWaze(`${r.adresse || ''} ${r.cp || ''} ${r.ville || ''}`); });
    const cp = document.createElement('button'); cp.type = 'button'; cp.className = 'btn btn-outline v2-copier'; cp.textContent = 'Copier';
    cp.addEventListener('click', () => copyAddr(`${r.adresse || ''}${r.adresse2 ? ', ' + r.adresse2 : ''} ${r.cp || ''} ${r.ville || ''}`.trim()));
    const wz = document.createElement('button'); wz.type = 'button'; wz.className = 'btn btn-outline v2-copier v2-waze'; v2WazeContenu(wz);
    wz.addEventListener('click', () => openWaze(`${r.adresse || ''} ${r.cp || ''} ${r.ville || ''}`));
    val.appendChild(wz); val.appendChild(cp); val.classList.add('v2-adr-ligne');
  }
  let complLigne = null;
  if(compl){
    complLigne = document.createElement('div');
    complLigne.style.cssText = 'margin-bottom:0.7rem;';
    complLigne.innerHTML = '<div style="font-size:0.75rem;text-transform:uppercase;letter-spacing:0.05em;color:var(--muted,#778);">Accès / complément</div><div class="v2-compl">' + escapeHtml(compl) + '</div>';
  }
  function carte(titre, els){
    els = els.filter(Boolean);
    if(!els.length) return null;
    const c = document.createElement('div');
    c.className = 'v2-rdv-card';
    if(titre) c.innerHTML = '<div class="v2-pose-titre">' + titre + '</div>';
    els.forEach(e => c.appendChild(e));
    return c;
  }
  // La note pour le technicien est mise en évidence dans la carte Client (ex. « ne pas sonner »)
  const noteLigne = lignes['Note pour le technicien'];
  if(noteLigne && noteLigne.children[1]){ noteLigne.children[1].classList.add('v2-note'); noteLigne.firstElementChild.style.color = '#e0584f'; noteLigne.firstElementChild.style.fontWeight = '700'; }
  const L = n => lignes[n];
  const cartes = [
    carte('Client', [L('Téléphone'), L('Email'), L('Adresse'), complLigne, noteLigne, L('Distance depuis Lens')]),
    carte('Appareil', [L('Appareils'), L('Photo de la plaque signalétique')]),
    carte('Absence', [L("Preuve d'absence")]),
    carte('Confirmation par email', [L('Confirmation email')])
  ].filter(Boolean);
  // Ce qui reste (lignes inattendues) est conservé à la suite
  const reste = [...cont.children];
  cont.innerHTML = '';
  cartes.forEach(c => cont.appendChild(c));
  reste.forEach(el => { if(!el.isConnected && !el.closest('.v2-rdv-card')) cont.appendChild(el); });
  const lab = cont.querySelector('.v2-rdv-card [style*="uppercase"]');
  const appCard = [...cont.querySelectorAll('.v2-rdv-card')].find(c => c.firstElementChild && c.firstElementChild.textContent === 'Appareil');
  if(appCard){ const l = appCard.children[1] && appCard.children[1].firstElementChild; if(l && l.textContent.trim() === 'Appareils') l.style.display = 'none'; }
  const confCard = [...cont.querySelectorAll('.v2-rdv-card')].find(c => c.firstElementChild && /Confirmation/.test(c.firstElementChild.textContent));
  if(confCard){ const l = confCard.children[1] && confCard.children[1].firstElementChild; if(l) l.style.display = 'none'; const rb = confCard.querySelector('#renvoyer-confirmation-btn'); if(rb){ rb.classList.add('v2-lien-btn'); rb.style.cssText = ''; v2SansPicto(rb); } }
}
(function(){
  const _sad = showAgendaDetail;
  showAgendaDetail = async function(){
    const res = await _sad.apply(this, arguments);
    try{ v2RdvAgencer(); }catch(e){ console.error('Fiche RDV :', e); }
    return res;
  };
})();

// ==================== DEVIS RAPIDE : générer + envoyer en un geste (additif, l'ancien devis reste disponible) ====================
function v2DqLignes(r){
  const l = buildFactureLignes(r);
  const rows = l.map(x => newDevisRow({
    titre: x.designation, description: x.description || '', quantite: x.quantite, unite: 'unité', prix_unitaire: x.prix_unitaire, remise: 0
  }));
  // Lignes standard toujours présentes, même si le montant n'était pas encore saisi
  if(!rows.some(x => x.titre === "Main d'œuvre")) rows.unshift(newDevisRow({ titre: "Main d'œuvre", description: [r.appareil, `${r.marque || ''} ${r.modele || ''}`.trim()].filter(Boolean).join(' — '), prix_unitaire: 0 }));
  if(!rows.some(x => x.titre === 'Déplacement')) rows.push(newDevisRow({ titre: 'Déplacement', description: 'Second déplacement : pose de la pièce', prix_unitaire: parseFloat((_agendaConfigCache || {}).tarifDeplacement2 ?? 25) || 0 }));
  return rows;
}
// Une ligne standard laissée à 0 € n'apparaît pas sur le devis
function v2DqRetirerVides(rows){ return rows.filter(x => !((x.titre === "Main d'œuvre" || x.titre === 'Déplacement') && !(x.quantite * x.prix_unitaire > 0))); }
// Crée (ou régénère) le devis lié au dossier, comme le fait le générateur habituel
async function v2DqCreerDevis(r, rows){
  const lignes = v2DqRetirerVides(rows).filter(x => x.titre.trim()).map(x => ({
    titre: x.titre.trim(), description: (x.description || '').trim(), quantite: x.quantite, unite: x.unite,
    prix_unitaire: x.prix_unitaire, remise: x.remise, total: x.quantite * x.prix_unitaire * (1 - x.remise / 100)
  }));
  if(!lignes.length) throw new Error('Aucune ligne');
  const montantTotal = lignes.reduce((s, l) => s + l.total, 0);
  const dateEmission = todayISO();
  const existant = devisLight.find(d => d.rapport_app_id === r.id);
  let numero, annee, sequence, devisAppId;
  if(existant){ numero = existant.numero; annee = existant.annee; sequence = existant.sequence; devisAppId = existant.app_id; }
  else { ({ annee, sequence, numero } = await getNextDevisNumero()); devisAppId = 'devis_' + Date.now(); }
  let acMontant = (r['paiement-statut'] === 'Acompte') ? (parseFloat(r['acompte-montant']) || 0) : 0;
  let acMode = acMontant > 0 ? (r['paiement-moyen'] || '') : '';
  if(!acMontant && r.depot_app_id){
    const dep = depots.find(x => x.app_id === r.depot_app_id);
    if(dep && parseFloat(dep.acompte_montant) > 0){ acMontant = parseFloat(dep.acompte_montant); acMode = dep.acompte_mode || ''; }
  }
  const doc = generateDevisPdf(r, numero, lignes, montantTotal, dateEmission, acMontant > 0 ? { montant: acMontant, mode: acMode } : null, r['piece-delai'] || '');
  const pdfBase64 = doc.output('datauristring').split(',')[1];
  const devisRow = {
    app_id: devisAppId, numero, annee, sequence, date_emission: dateEmission, rapport_app_id: r.id, client_id: r.client_id || null,
    client_nom: r.nom || '', client_prenom: r.prenom || '', client_adresse: r.adresse || '', client_cp: r.cp || '', client_ville: r.ville || '',
    lignes: JSON.stringify(lignes), montant_total: montantTotal, pdf_base64: pdfBase64, statut: 'genere'
  };
  let token = null;
  if(existant){
    const { data } = await sb.from('devis').select('token').eq('app_id', devisAppId).single();
    token = data && data.token;
    if(!token){ token = 'dvt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10); devisRow.token = token; }
    const { error } = await sb.from('devis').update(devisRow).eq('app_id', devisAppId);
    if(error) throw error;
  } else {
    token = 'dvt_' + Date.now() + '_' + Math.random().toString(36).slice(2, 10);
    devisRow.token = token; devisRow.statut_client = 'en_attente';
    const { error } = await sb.from('devis').insert(devisRow);
    if(error) throw error;
    devisLight.push({ app_id: devisAppId, numero, rapport_app_id: r.id, annee, sequence });
  }
  if(r['devis-a-faire']){ r['devis-a-faire'] = false; try{ await saveReportToSupabase(r); }catch(e){ console.error(e); } }
  return { devisAppId, numero, token, pdfBase64, montant: montantTotal };
}

// Pièces du dossier saisies depuis le devis rapide : mêmes champs et mêmes calculs que l'étape « Pièces détachées » du compte-rendu
function v2DqLivraisonPrix(r){
  const tarifs = (_agendaConfigCache && _agendaConfigCache.tarifsLivraison && _agendaConfigCache.tarifsLivraison.length) ? _agendaConfigCache.tarifsLivraison : defaultTarifsLivraison();
  const idx = parseInt(r.livraison, 10);
  return tarifs[idx] ? (parseFloat(tarifs[idx].prix) || 0) : (tarifs[0] ? (parseFloat(tarifs[0].prix) || 0) : 10);
}
function v2DqPiecesUtiles(rows){ return rows.filter(x => x.nom.trim() || coutReelLigne(x) > 0 || parseNumFr(x.prixConseille) > 0); }
function v2DqPiecesTotaux(r, rows){
  const valides = v2DqPiecesUtiles(rows), fact = valides.filter(x => x.statutClient !== 'refusee');
  const fourn = fact.reduce((s, x) => s + coutReelLigne(x), 0);
  const livraison = fourn > 0 ? v2DqLivraisonPrix(r) : 0;
  const factureTotal = fact.reduce((s, x) => { const b = baseMargeLigne(x); return s + (b > 0 ? calculerPrixVente(b, 0) : 0); }, 0) + livraison;
  return { valides, fourn, factureTotal, livraison };
}
function v2DqPiecesJson(rows){
  return v2DqPiecesUtiles(rows).filter(x => x.nom.trim()).map(x => {
    const b = baseMargeLigne(x);
    return { nom: cleanNom(x.nom), ref: cleanRef(x.ref), prixVente: (x.statutClient !== 'refusee' && b > 0) ? calculerPrixVente(b, 0) : 0,
      statutClient: x.statutClient || 'acceptee', motifRefus: x.motifRefus || '', prixHt: x.prixHt, tva: x.tva, prixConseille: x.prixConseille, baseMarge: x.baseMarge };
  });
}
// Lignes « Pièce » du devis, avec la livraison répartie comme dans la facture
function v2DqLignesPieces(r, rows){
  const t = v2DqPiecesTotaux(r, rows);
  if(!t.valides.length) return [];
  const rr = Object.assign({}, r, { piecesCommandees: v2DqPiecesJson(rows), 'cout-pieces': t.factureTotal, piecesPosees: [], stockPieces: [], pieceDeposeNom: null, 'piece-desc': '' });
  return buildFactureLignes(rr).filter(l => l.designation === 'Pièce');
}
function v2DqPiecesPersister(r, rows, autres){
  const t = v2DqPiecesTotaux(r, rows);
  if(!t.valides.length) return false;
  const somme = nom => (autres || []).filter(x => x.titre === nom).reduce((s, x) => s + x.quantite * x.prix_unitaire, 0);
  if((autres || []).some(x => x.titre === "Main d'œuvre")) r['cout-mo'] = String(somme("Main d'œuvre"));
  if((autres || []).some(x => x.titre === 'Déplacement')) r['cout-deplacement'] = String(somme('Déplacement'));
  r.piecesCommandees = v2DqPiecesJson(rows);
  r['piece-desc'] = t.valides.map(x => x.nom.trim() ? (cleanNom(x.nom) + (x.ref && x.ref.trim() ? ` (Réf. ${cleanRef(x.ref)})` : '') + (x.statutClient === 'refusee' ? ' [refusée par le client]' : '')) : '').filter(Boolean).join(', ');
  r['prix-fournisseur'] = t.fourn > 0 ? t.fourn.toFixed(2) : '';
  r['piece-cout'] = r['cout-pieces'] = t.factureTotal > 0 ? t.factureTotal.toFixed(2) : '';
  r['commande-piece'] = true;
  const sous = (parseFloat(r['cout-mo']) || 0) + totalPrestations(r) + (parseFloat(r['cout-pieces']) || 0) + (parseFloat(r['cout-deplacement']) || 0);
  const total = Math.max(0, sous - calculerMontantRemise(r));
  r['cout-total'] = total.toFixed(2);
  const ps = r['paiement-statut'];
  let reste = ps === 'Acompte' ? total - (parseFloat(r['acompte-montant']) || 0) : (ps === 'Non_paye' ? total : 0);
  r['reste-encaisser'] = Math.max(0, reste).toFixed(2);
  return true;
}

async function ouvrirDevisRapide(r, apres){
  if(!_agendaConfigCache){ try{ await getAgendaParams(); }catch(e){} }
  const fin = () => { const o = document.getElementById('v2-dq-ov'); if(o) o.remove(); if(typeof apres === 'function') apres(); };
  const dejaPosees = (Array.isArray(r.piecesPosees) && r.piecesPosees.length) || r.pieceDeposeNom || (Array.isArray(r.stockPieces) && r.stockPieces.length);
  const detailOk = Array.isArray(r.piecesCommandees) && r.piecesCommandees.length;
  const modePieces = !dejaPosees && (detailOk || !(parseFloat(r['cout-pieces']) > 0));
  let pieceRows = [];
  if(modePieces){
    pieceRows = detailOk ? eclaterLignesFusionnees(restaurerLignesPiecesCommandees(r)) : [newCommandePieceRow({ nom: (r['piece-desc'] || '').trim() })];
  }
  const rows = v2DqLignes(r).filter(x => !(modePieces && x.titre === 'Pièce'));
  const tel = String(r.tel || '').split(/[\/;,\n]/)[0].replace(/[^\d+]/g, '');
  let canal = tel ? 'sms' : (r.email || r.client_id ? 'mail' : 'site');
  const eur = n => (Math.round(n * 100) / 100).toFixed(2).replace('.', ',') + ' €';
  const totalDevis = () => rows.reduce((s, x) => s + x.quantite * x.prix_unitaire, 0) + (modePieces ? v2DqLignesPieces(r, pieceRows).reduce((s, l) => s + (parseFloat(l.total) || 0), 0) : 0);
  let ov = document.getElementById('v2-dq-ov'); if(ov) ov.remove();
  ov = document.createElement('div'); ov.id = 'v2-dq-ov'; ov.className = 'v2-dq-ov';
  document.body.appendChild(ov);
  const nom = `${r.prenom || ''} ${r.nom || ''}`.trim() || 'Client';
  const maj = () => {
    const t = document.getElementById('v2-dq-total'); if(t) t.textContent = eur(totalDevis());
    if(!modePieces) return;
    const lp = v2DqLignesPieces(r, pieceRows);
    const fact = pieceRows.filter(x => (x.nom.trim() || coutReelLigne(x) > 0 || parseNumFr(x.prixConseille) > 0) && x.statutClient !== 'refusee');
    pieceRows.forEach(x => {
      const el = ov.querySelector('[data-pv="' + x.id + '"]'); if(!el) return;
      const k = fact.indexOf(x);
      el.textContent = k >= 0 && lp[k] ? eur(parseFloat(lp[k].total) || 0) : '—';
    });
    const l = document.getElementById('v2-dq-liv'); if(l){ const tt = v2DqPiecesTotaux(r, pieceRows); l.textContent = tt.livraison > 0 ? 'Livraison de ' + eur(tt.livraison) + ' incluse dans le prix des pièces.' : ''; }
  };
  const champ = (cls, ph, v, extra) => '<input type="text" inputmode="decimal" class="' + cls + '" placeholder="' + ph + '" value="' + escapeHtml(String(v == null ? '' : v)) + '" ' + (extra || '') + '>';
  function ecranEdition(){
    const htmlPieces = !modePieces ? '' :
      '<div class="v2-dq-lab" style="margin-top:0.2rem;">Pièces</div><div class="v2-dq-box">' + pieceRows.map((x, i) =>
        '<div class="v2-dq-pc" data-id="' + x.id + '">' +
        '<input type="text" data-p="nom" placeholder="Désignation de la pièce" value="' + escapeHtml(x.nom) + '">' +
        '<div class="v2-dq-pc-r"><input type="text" data-p="ref" placeholder="Référence" value="' + escapeHtml(x.ref || '') + '"><button type="button" class="v2-lien-btn" data-copyref="' + x.id + '">Copier</button></div>' +
        '<div class="v2-dq-pc-g"><label>Achat HT<input type="text" inputmode="decimal" data-p="prixHt" placeholder="0,00" value="' + escapeHtml(String(x.prixHt == null ? '' : x.prixHt)) + '"></label>' +
        '<label>TVA %<input type="text" inputmode="decimal" data-p="tva" value="' + escapeHtml(String(x.tva)) + '"></label>' +
        '<label>Conseillé<input type="text" inputmode="decimal" data-p="prixConseille" placeholder="facultatif" value="' + escapeHtml(String(x.prixConseille || '')) + '"></label></div>' +
        '<div class="v2-dq-pc-b"><span>Marge sur</span><button type="button" class="v2-dq-mini' + (x.baseMarge !== 'conseille' ? ' on' : '') + '" data-base="ttc" data-id="' + x.id + '">mon coût</button><button type="button" class="v2-dq-mini' + (x.baseMarge === 'conseille' ? ' on' : '') + '" data-base="conseille" data-id="' + x.id + '">le conseillé</button></div>' +
        '<div class="v2-dq-pc-f"><span>Facturé au client : <b data-pv="' + x.id + '">—</b></span><button type="button" class="v2-lien-btn" data-delp="' + x.id + '">Retirer</button></div></div>').join('') +
        '<div style="padding:0.4rem 0;"><button type="button" class="v2-lien-btn" id="v2-dq-addp">Ajouter une pièce</button></div><div class="v2-dq-lab" id="v2-dq-liv" style="margin:0 0 0.5rem;"></div></div>';
    ov.innerHTML = '<div class="v2-dq">' +
      '<div class="v2-dq-h"><div style="font-weight:700;font-size:1.05rem;">Devis</div><span class="v2-dq-chip">En devis</span></div>' +
      '<div class="v2-dq-sub">' + escapeHtml(nom) + (r.appareil ? ' · ' + escapeHtml(r.appareil) : '') + '</div>' + htmlPieces +
      '<div class="v2-dq-lab">' + (modePieces ? 'Autres lignes' : 'Lignes du devis') + '</div><div class="v2-dq-box">' + rows.map((x, i) => '<div class="v2-dq-lnx"><input type="text" data-i="' + i + '" data-f="titre" value="' + escapeHtml(x.titre) + '" placeholder="Désignation"><div class="v2-dq-lnx-b"><label>Qté<input type="number" min="1" step="1" data-i="' + i + '" data-f="quantite" value="' + x.quantite + '"></label><label>Prix<input type="number" min="0" step="0.01" data-i="' + i + '" data-f="prix_unitaire" value="' + x.prix_unitaire + '"></label><button type="button" class="v2-lien-btn" data-del="' + i + '">Retirer</button></div></div>').join('') +
      '<div style="padding:0.4rem 0;"><button type="button" class="v2-lien-btn" id="v2-dq-add">Ajouter une ligne</button></div>' +
      '<div class="v2-dq-ln" style="border:0;padding-top:0.4rem;"><b>Total</b><b id="v2-dq-total" style="font-size:1.15rem;">' + eur(totalDevis()) + '</b></div></div>' +
      '<div class="v2-dq-lab">Envoyer par</div><div class="v2-choix v2-dq-seg">' +
      [['sms', 'SMS', 'Lien de réponse'], ['mail', 'Email', 'PDF + lien'], ['site', 'Sur place', 'Accord du client']].map(c => '<button type="button" class="v2-choix-btn' + (canal === c[0] ? ' btn-secondary' : '') + '" data-c="' + c[0] + '"><strong>' + c[1] + '</strong><span>' + c[2] + '</span></button>').join('') + '</div>' +
      '<div class="v2-dq-lab" id="v2-dq-err" style="color:#e0584f;"></div>' +
      '<button type="button" class="btn btn-primary" id="v2-dq-go" style="width:100%;margin-top:0.8rem;">' + (canal === 'site' ? 'Créer le devis' : 'Envoyer le devis') + '</button>' +
      '<div style="display:flex;justify-content:space-between;margin-top:0.7rem;"><button type="button" class="v2-lien-btn" id="v2-dq-detail">Modifier en détail</button><button type="button" class="v2-lien-btn" id="v2-dq-plus-tard">Plus tard</button></div></div>';
    ov.querySelectorAll('input[data-i]').forEach(inp => inp.addEventListener('input', () => {
      const row = rows[+inp.dataset.i], f = inp.dataset.f;
      row[f] = f === 'titre' ? inp.value : (parseFloat(inp.value) || (f === 'quantite' ? 1 : 0));
      maj();
    }));
    ov.querySelectorAll('[data-del]').forEach(b => b.addEventListener('click', () => { rows.splice(+b.dataset.del, 1); if(!rows.length && !modePieces) rows.push(newDevisRow()); ecranEdition(); }));
    document.getElementById('v2-dq-add').addEventListener('click', () => { rows.push(newDevisRow()); ecranEdition(); });
    if(modePieces){
      ov.querySelectorAll('.v2-dq-pc').forEach(box => {
        const x = pieceRows.find(p => p.id === box.dataset.id);
        box.querySelectorAll('input[data-p]').forEach(inp => inp.addEventListener('input', () => { x[inp.dataset.p] = inp.value; maj(); }));
      });
      ov.querySelectorAll('[data-base]').forEach(b => b.addEventListener('click', () => { pieceRows.find(p => p.id === b.dataset.id).baseMarge = b.dataset.base; ecranEdition(); }));
      ov.querySelectorAll('[data-delp]').forEach(b => b.addEventListener('click', () => { pieceRows = pieceRows.filter(p => p.id !== b.dataset.delp); if(!pieceRows.length) pieceRows.push(newCommandePieceRow()); ecranEdition(); }));
      ov.querySelectorAll('[data-copyref]').forEach(b => b.addEventListener('click', () => { const x = pieceRows.find(p => p.id === b.dataset.copyref); if(x && x.ref && navigator.clipboard) navigator.clipboard.writeText(x.ref).then(() => showToast('Référence copiée')); }));
      document.getElementById('v2-dq-addp').addEventListener('click', () => { pieceRows.push(newCommandePieceRow()); ecranEdition(); });
    }
    maj();
    ov.querySelectorAll('.v2-dq-seg button').forEach(b => b.addEventListener('click', () => { canal = b.dataset.c; ecranEdition(); }));
    document.getElementById('v2-dq-plus-tard').addEventListener('click', async () => {
      if(modePieces){
        try{ if(v2DqPiecesPersister(r, pieceRows, rows)){ await saveReportToSupabase(r); showToast('Pièces et prix enregistrés dans le dossier'); } }
        catch(e){ console.error('Pièces du devis :', e); showToast('Enregistrement des pièces impossible', true); }
      }
      fin();
    });
    document.getElementById('v2-dq-detail').addEventListener('click', () => {
      ov.remove(); window._v2DqAncien = true; currentDetailReport = r;
      document.getElementById('generer-devis-btn').click(); window._v2DqAncien = false;
      if(typeof apres === 'function') apres();
    });
    document.getElementById('v2-dq-go').addEventListener('click', async () => {
      const go = document.getElementById('v2-dq-go'), err = document.getElementById('v2-dq-err');
      err.textContent = '';
      let email = '';
      if(canal === 'sms' && !tel){ err.textContent = 'Numéro de téléphone manquant'; return; }
      if(canal === 'mail'){ email = await getEmailAJour(r); if(!email){ err.textContent = 'Email du client manquant'; return; } }
      go.disabled = true; go.textContent = 'Création du devis…';
      let dv;
      try{
        let lignesDevis = rows;
        if(modePieces){
          if(v2DqPiecesPersister(r, pieceRows, rows)) await saveReportToSupabase(r);
          const lp = v2DqLignesPieces(r, pieceRows).map(l => newDevisRow({ titre: l.designation, description: l.description || '', quantite: l.quantite, unite: 'unité', prix_unitaire: l.prix_unitaire, remise: 0 }));
          lignesDevis = [...rows.filter(x => x.titre !== 'Déplacement'), ...lp, ...rows.filter(x => x.titre === 'Déplacement')];
        }
        dv = await v2DqCreerDevis(r, lignesDevis);
      }
      catch(e){ console.error('Devis rapide :', e); err.textContent = 'Échec de la création du devis'; go.disabled = false; go.textContent = 'Réessayer'; return; }
      try{
        if(canal === 'mail'){
          const { error } = await sb.functions.invoke('send-devis', { body: { email, nom: r.nom, prenom: r.prenom, numero: dv.numero, montant: dv.montant, pdf_base64: dv.pdfBase64, token: dv.token } });
          if(error) throw error;
        }
        if(canal !== 'site') await sb.from('devis').update({ statut: 'envoye' }).eq('app_id', dv.devisAppId);
      }catch(e){ console.error('Envoi devis :', e); err.textContent = 'Devis créé mais envoi impossible : réessaie depuis le dossier'; go.disabled = false; go.textContent = 'Réessayer'; return; }
      ecranSuivi(dv);
      if(canal === 'sms'){
        const base = 'https://www.technikhome.fr/reponse-devis.html?token=' + encodeURIComponent(dv.token);
        ouvrirSms(tel, `Bonjour ${r.prenom || ''}, voici votre devis Technik-Home n° ${dv.numero} de ${eur(dv.montant)}.\nAccepter : ${base}&action=accepter\nRefuser : ${base}&action=refuser\nJonathan - 07 59 70 54 97`);
      }
    });
  }
  function ecranSuivi(dv){
    const lib = canal === 'sms' ? 'Envoyé par SMS' : canal === 'mail' ? 'Envoyé par email' : 'Devis créé';
    ov.innerHTML = '<div class="v2-dq"><div class="v2-dq-h"><div style="font-weight:700;font-size:1.05rem;">Devis ' + escapeHtml(dv.numero) + '</div><span class="v2-dq-chip">En devis</span></div>' +
      '<div class="v2-dq-sub">' + escapeHtml(nom) + ' · ' + eur(dv.montant) + '</div>' +
      '<div class="v2-dq-box"><div class="v2-dq-st"><span class="v2-dq-dot ok"></span>' + lib + '</div><div class="v2-dq-st"><span class="v2-dq-dot"></span>En attente de la réponse du client</div></div>' +
      (canal === 'site'
        ? '<div class="v2-dq-lab">Réponse du client</div><div class="v2-choix"><button type="button" class="v2-choix-btn" id="v2-dq-ok"><strong>Il accepte</strong><span>Dossier en attente de pièce</span></button><button type="button" class="v2-choix-btn" id="v2-dq-ko"><strong>Il refuse</strong><span>Dossier classé terminé</span></button></div>'
        : '<div class="v2-dq-lab">Le statut du dossier changera tout seul dès que le client répond.</div>') +
      '<button type="button" class="btn btn-primary" id="v2-dq-fin" style="width:100%;margin-top:0.8rem;">Terminer</button></div>';
    document.getElementById('v2-dq-fin').addEventListener('click', fin);
    const ok = document.getElementById('v2-dq-ok'), ko = document.getElementById('v2-dq-ko');
    if(ok) ok.addEventListener('click', async () => {
      try{
        const dateJour = new Date().toISOString().slice(0, 10);
        const { error } = await sb.from('devis').update({ statut_client: 'accepte', date_reponse_client: dateJour, reponse_vue: true }).eq('app_id', dv.devisAppId);
        if(error) throw error;
        const d = devisLight.find(x => x.app_id === dv.devisAppId); if(d){ d.statut_client = 'accepte'; d.date_reponse_client = dateJour; }
        await synchroStatutsEnDevis(); showToast('Devis accepté : dossier en attente de pièce'); fin();
      }catch(e){ console.error(e); showToast('Échec de la mise à jour', true); }
    });
    if(ko) ko.addEventListener('click', async () => {
      try{ await classerDevisSansSuite(dv.devisAppId, r.id, 'Refusé par le client (sur place)', 'refuse'); showToast('Devis refusé : dossier classé'); fin(); }
      catch(e){ console.error(e); showToast('Échec de la mise à jour', true); }
    });
  }
  ecranEdition();
}

// Liste des dossiers qui attendent un devis (Ma journée)
function v2ListeDevisAFaire(){
  const liste = reports.filter(r => devisAFaire(r));
  const rafraichir = () => { try{ renderJournee(); }catch(e){} };
  if(liste.length === 1){ ouvrirDevisRapide(liste[0], rafraichir); return; }
  let ov = document.getElementById('v2-dq-ov'); if(ov) ov.remove();
  ov = document.createElement('div'); ov.id = 'v2-dq-ov'; ov.className = 'v2-dq-ov';
  ov.innerHTML = '<div class="v2-dq"><div class="v2-dq-h"><div style="font-weight:700;font-size:1.05rem;">Devis à faire</div></div><div class="v2-dq-box" style="padding:0.2rem 0.9rem;">' +
    liste.map(r => '<button type="button" class="v2-dq-item" data-id="' + escapeHtml(r.id) + '"><b>' + escapeHtml(`${r.prenom || ''} ${r.nom || ''}`.trim() || 'Client') + '</b><span>' + escapeHtml([r.appareil, r.marque].filter(Boolean).join(' ')) + '</span></button>').join('') +
    '</div><button type="button" class="v2-lien-btn" id="v2-dq-close" style="margin-top:0.8rem;">Fermer</button></div>';
  document.body.appendChild(ov);
  document.getElementById('v2-dq-close').addEventListener('click', () => ov.remove());
  ov.querySelectorAll('.v2-dq-item').forEach(b => b.addEventListener('click', () => {
    const r = reports.find(x => x.id === b.dataset.id); ov.remove();
    if(r) ouvrirDevisRapide(r, rafraichir);
  }));
}
// Bandeau « Devis à faire » en haut de la fiche dossier
(function(){
  const _rdc = renderDetailContent;
  renderDetailContent = function(r, container){
    const res = _rdc.apply(this, arguments);
    try{
      if(!container && devisAFaire(r)){
        const c = document.getElementById('detail-content');
        if(c && !c.querySelector('.v2-dq-banner')){
          const b = document.createElement('div');
          b.className = 'v2-dq-banner';
          b.innerHTML = '<div><b>Devis à faire</b><span>Les montants du dossier sont repris, il ne reste qu\'à le créer.</span></div><button type="button" class="btn btn-primary">Créer le devis</button>';
          b.querySelector('button').addEventListener('click', () => ouvrirDevisRapide(r, () => { if(currentDetailReport && currentDetailReport.id === r.id) renderDetailContent(currentDetailReport); }));
          c.insertBefore(b, c.firstChild);
        }
      }
    }catch(e){ console.error('Bandeau devis :', e); }
    return res;
  };
})();
// Fiche dossier « En devis » sans devis : le bouton habituel ouvre le devis rapide (l'ancien reste via « Modifier en détail »)
document.getElementById('generer-devis-btn')?.addEventListener('click', e => {
  if(window._v2DqAncien || !currentDetailReport) return;
  const r = currentDetailReport;
  if(r.statut === 'En_devis' && !devisLight.find(d => d.rapport_app_id === r.id)){
    e.stopImmediatePropagation();
    ouvrirDevisRapide(r);
  }
}, true);

// ==================== PHRASES RAPIDES POUR LE RAPPORT ====================
(function(){
  return; // phrases rapides retirées (demande utilisateur)
  const ta = document.getElementById('f-travaux');
  if(!ta) return;
  const phrases = ['Remplacement de la pompe de vidange','Nettoyage du filtre','Remplacement de la résistance','Remplacement des charbons du moteur','Remplacement du roulement','Remplacement du joint de hublot','Réparation de la carte électronique','Détartrage','Test de fonctionnement OK','Pièce à commander'];
  const box = document.createElement('div');
  box.style.cssText = 'display:flex;flex-wrap:wrap;gap:0.4rem;margin-top:0.4rem;';
  phrases.forEach(p => {
    const b = document.createElement('button');
    b.type = 'button'; b.className = 'pill'; b.textContent = p;
    b.style.cssText = 'font-size:0.78rem;padding:0.35rem 0.8rem;';
    b.addEventListener('click', () => {
      const v = ta.value.trim();
      ta.value = v ? (/[.!?]$/.test(v) ? v + ' ' : v + '. ') + p : p;
      ta.dispatchEvent(new Event('input', {bubbles:true}));
      ta.focus();
    });
    box.appendChild(b);
  });
  ta.insertAdjacentElement('afterend', box);
})();

// ==================== SIGNATURE AU DÉPÔT (si la colonne signature_depot existe) ====================
(function(){
  const cv = document.getElementById('depot-sig-canvas');
  const wrap = document.getElementById('depot-sig-wrap');
  if(!cv || !wrap) return;
  let ink = false, ctx = null;
  function prep(){
    const r = cv.getBoundingClientRect();
    cv.width = Math.max(300, r.width) * (window.devicePixelRatio || 1);
    cv.height = 140 * (window.devicePixelRatio || 1);
    ctx = cv.getContext('2d');
    ctx.scale(window.devicePixelRatio || 1, window.devicePixelRatio || 1);
    ctx.strokeStyle = '#1a1a2e'; ctx.lineWidth = 2; ctx.lineCap = 'round'; ctx.lineJoin = 'round';
    ink = false;
  }
  attachDrawing(cv, () => ctx, () => { ink = true; });
  document.getElementById('depot-sig-clear').addEventListener('click', prep);
  window.v2DepotSigActive = () => wrap.style.display !== 'none';
  window.v2DepotSigHasInk = () => ink;
  window.v2DepotSigData = () => cv.toDataURL('image/png');
  // Affichage : seulement pour un nouveau dépôt et si la colonne existe en base
  const view = document.getElementById('view-depot-edit');
  new MutationObserver(() => {
    if(!view.classList.contains('active')) return;
    const nouveau = !editingDepotAppId;
    const colOk = Array.isArray(window._depotColsAll) && window._depotColsAll.indexOf('signature_depot') !== -1;
    const veut = nouveau && colOk && !window._depotSavParentAppId;
    if(veut && wrap.style.display === 'none'){ wrap.style.display = ''; setTimeout(prep, 50); }
    if(!veut) wrap.style.display = 'none';
  }).observe(view, {attributes:true, attributeFilter:['class']});
})();

// ==================== POSE DE PIÈCE EN ÉTAPES (mêmes champs et mêmes boutons qu'avant) ====================
(function(){
  try{
    const modal = document.getElementById('pose-piece-modal');
    if(!modal) return;
    const inner = modal.firstElementChild;
    const kids = Array.from(inner.children);
    const iStock = kids.findIndex(k => k.tagName === 'LABEL' && /stock/i.test(k.textContent));
    const iPhoto = kids.findIndex(k => k.tagName === 'LABEL' && /Photo\(s\)/.test(k.textContent));
    const iHr = kids.findIndex(k => k.tagName === 'HR');
    const iAct = kids.length - 1;
    if(iStock < 0 || iPhoto < 0 || iHr < 0 || !(iStock < iPhoto && iPhoto < iHr && iHr < iAct)) return; // sécurité : on garde l'ancienne modale
    const mk = (from, to) => { const d = document.createElement('div'); d.className = 'pp-step'; inner.insertBefore(d, kids[from]); for(let i = from; i <= to; i++) d.appendChild(kids[i]); return d; };
    const s1 = mk(iStock, iPhoto - 1), s2 = mk(iPhoto, iHr), s3 = mk(iHr + 1, iAct - 1);
    const s4 = document.createElement('div'); s4.className = 'pp-step';
    s4.innerHTML = `<div style="font-weight:700;margin-bottom:0.5rem;">Signature du client</div>
      <div id="pp-sig-status" style="font-size:0.9rem;margin-bottom:0.8rem;"></div>
      <button type="button" class="btn btn-secondary" id="pp-sig-btn" style="width:100%;min-height:48px;">Faire signer le client</button>
      <div style="font-size:0.78rem;color:var(--text-muted);margin-top:0.8rem;line-height:1.4;">Obligatoire pour terminer le dossier. La signature est enregistrée dans le dossier avant la validation.</div>`;
    const actions = kids[iAct];
    inner.insertBefore(s4, actions);
    const steps = [s1, s2, s3, s4];
    const titres = ['1 · Pièce', '2 · Photos', '3 · Paiement', '4 · Signature'];
    const bar = document.createElement('div');
    bar.style.cssText = 'display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:6px;font-size:0.72rem;margin-bottom:1rem;';
    inner.insertBefore(bar, s1);
    const cancel = document.getElementById('pose-piece-cancel-btn');
    const save = document.getElementById('pose-piece-save-btn');
    const prev = document.createElement('button'); prev.type = 'button'; prev.className = 'btn btn-outline'; prev.textContent = 'Précédent';
    const next = document.createElement('button'); next.type = 'button'; next.className = 'btn btn-primary'; next.textContent = 'Suivant';
    actions.insertBefore(prev, save); actions.insertBefore(next, save);
    actions.style.flexWrap = 'wrap'; actions.style.justifyContent = 'stretch';
    [cancel, prev, next, save].forEach(b => { if(b){ b.style.flex = '1 1 auto'; b.style.padding = '0.7rem 0.8rem'; b.style.minWidth = '0'; } });
    let cur = 1;
    function sigOk(){ return !!(typeof currentDetailReport !== 'undefined' && currentDetailReport && currentDetailReport.signature); }
    function refresh(){
      const statut = (document.getElementById('pose-piece-statut') || {}).value;
      const need = statut === 'Terminée';
      const st = document.getElementById('pp-sig-status');
      if(st) st.innerHTML = sigOk() ? '<span style="color:var(--green);font-weight:700;">Signature enregistrée</span>' : (need ? '<span style="color:var(--red);font-weight:700;">Signature manquante : obligatoire pour terminer</span>' : '<span style="color:var(--text-muted);">Non obligatoire tant que le dossier n\'est pas terminé</span>');
      const btn = document.getElementById('pp-sig-btn'); if(btn) btn.textContent = sigOk() ? 'Refaire signer le client' : 'Faire signer le client';
      save.disabled = (cur === 4) && need && !sigOk();
      save.style.opacity = save.disabled ? '0.45' : '';
    }
    function go(n){
      cur = Math.max(1, Math.min(4, n));
      steps.forEach((s, i) => s.style.display = (i + 1 === cur) ? 'block' : 'none');
      bar.innerHTML = titres.map((t, i) => `<div><div style="height:5px;border-radius:4px;background:${i + 1 <= cur ? 'var(--orange)' : 'rgba(128,140,155,0.35)'};"></div><div style="margin-top:5px;${i + 1 === cur ? 'font-weight:700;' : 'color:var(--text-muted);'}">${t}</div></div>`).join('');
      prev.style.display = cur > 1 ? '' : 'none';
      next.style.display = cur < 4 ? '' : 'none';
      save.style.display = cur === 4 ? '' : 'none';
      refresh();
      inner.scrollTop = 0;
    }
    prev.addEventListener('click', () => go(cur - 1));
    next.addEventListener('click', () => {
      if(cur === 1){
        const ok = (posePieceRows || []).some(r => (r.nom || '').trim());
        if(!ok){ showToast('Merci de renseigner au moins une pièce', true); return; }
      }
      go(cur + 1);
    });
    document.getElementById('pp-sig-btn').addEventListener('click', () => {
      if(!currentDetailReport) return;
      window._quickSignReportId = currentDetailReport.id;
      document.getElementById('fullscreen-sig').click();
    });
    const sel = document.getElementById('pose-piece-statut'); if(sel) sel.addEventListener('change', refresh);
    setInterval(() => { if(modal.style.display === 'flex' && cur === 4) refresh(); }, 800);
    let ouvert = false;
    new MutationObserver(() => {
      const o = modal.style.display === 'flex';
      if(o && !ouvert) go(1);
      ouvert = o;
    }).observe(modal, {attributes:true, attributeFilter:['style']});
    go(1);
  }catch(e){ console.error('Assistant pose de pièce non activé :', e); }
})();
