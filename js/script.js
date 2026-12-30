// Nom unique : toutes les applis du même compte GitHub Pages partagent la même mémoire.
const NOM_APPLI = 'vitesse-rotation-fraiseuse';

// --- Vitesses de coupe Vc en m/min, FRAISAGE (à modifier ici) ---
const matieres = {
  'Acier doux (S235)':        {ars:25, carbure:80,  plaquettes:140},
  'Acier mi-dur (C45)':       {ars:20, carbure:70,  plaquettes:120},
  'Acier allié (42CrMo4)':    {ars:15, carbure:60,  plaquettes:100},
  'Inox (304, 316)':          {ars:15, carbure:60,  plaquettes:100},
  'Fonte grise':              {ars:20, carbure:80,  plaquettes:100},
  'Aluminium':                {ars:80, carbure:180, plaquettes:300},
  'Laiton, bronze':           {ars:40, carbure:90,  plaquettes:200},
  'Plastique (POM, PA)':      {ars:50, carbure:150, plaquettes:150},
};
// --- Avance par dent fz (à modifier ici) ---
// ars et carbure : en % du diamètre de la fraise (0.4 donne 0,04 mm pour une fraise de 10)
// plaquettes : directement en mm, quel que soit le diamètre
const avances = {
  'Acier doux (S235)':        {ars:0.4, carbure:0.5, plaquettes:0.10},
  'Acier mi-dur (C45)':       {ars:0.4, carbure:0.5, plaquettes:0.10},
  'Acier allié (42CrMo4)':    {ars:0.3, carbure:0.4, plaquettes:0.08},
  'Inox (304, 316)':          {ars:0.4, carbure:0.4, plaquettes:0.08},
  'Fonte grise':              {ars:0.4, carbure:0.5, plaquettes:0.12},
  'Aluminium':                {ars:0.4, carbure:0.8, plaquettes:0.12},
  'Laiton, bronze':           {ars:0.6, carbure:0.6, plaquettes:0.10},
  'Plastique (POM, PA)':      {ars:0.4, carbure:1,   plaquettes:0.12},
};
// Avance par dent à ne pas dépasser pour les grosses fraises ars et carbure, en mm
const FZ_MAXI = 0.1;
// --- Vitesses de coupe Vc en m/min, PERÇAGE (à modifier ici) ---
const percage = {
  'Acier doux (S235)':        {ars:25, carbure:70},
  'Acier mi-dur (C45)':       {ars:20, carbure:70},
  'Acier allié (42CrMo4)':    {ars:20, carbure:60},
  'Inox (304, 316)':          {ars:10, carbure:40},
  'Fonte grise':              {ars:15, carbure:80},
  'Aluminium':                {ars:30, carbure:100},
  'Laiton, bronze':           {ars:35, carbure:100},
  'Plastique (POM, PA)':      {ars:20, carbure:100},
};

const nomsOutils = {ars:'Fraise acier rapide (HSS)', carbure:'Fraise carbure', plaquettes:'Fraise à plaquettes carbure'};
const nomsForets = {ars:'Foret acier rapide (HSS)', carbure:'Foret carbure'};
// Types d'outils à enregistrer : le travail et l'outil de la page Calcul
const typesOutils = {
  'fraisage|ars':nomsOutils.ars, 'fraisage|carbure':nomsOutils.carbure, 'fraisage|plaquettes':nomsOutils.plaquettes,
  'percage|ars':nomsForets.ars, 'percage|carbure':nomsForets.carbure,
};
const nomsCourts = {ars:'HSS', carbure:'carbure', plaquettes:'plaquettes'};
let travail = 'fraisage';
let fzModifie = false; // vrai quand l'utilisateur a tapé sa propre avance par dent

// --- Outils ---
const el = id => document.getElementById(id);
const CLE_HISTORIQUE = NOM_APPLI+'-historique';
const CLE_OUTILS = NOM_APPLI+'-outils';
const CLE_MACHINES = NOM_APPLI+'-machines';
const lireHistorique = () => JSON.parse(localStorage.getItem(CLE_HISTORIQUE)) || [];
const ecrireHistorique = data => localStorage.setItem(CLE_HISTORIQUE, JSON.stringify(data));
// Mes outils : [{id, travail, outil, d, z, nom}], z=null pour un foret
const lireOutils = () => JSON.parse(localStorage.getItem(CLE_OUTILS)) || [];
const ecrireOutils = data => localStorage.setItem(CLE_OUTILS, JSON.stringify(data));
// Toutes les fraiseuses enregistrées : {actif:id de la fraiseuse choisie, machines:[{id, nom, ...réglages}]}
const lireMachines = () => JSON.parse(localStorage.getItem(CLE_MACHINES)) || {actif:null, machines:[]};
const ecrireMachines = data => localStorage.setItem(CLE_MACHINES, JSON.stringify(data));
const trouverMachine = id => lireMachines().machines.find(m=>m.id===id);
const MACHINE_VIDE = {type:'courroie', harnais:false, moteurs:1, positions:[], valeurs:{}, maxi:null, avances:[], manivelle:null};
// La fraiseuse choisie sur la page principale
const lireMachine = () => trouverMachine(lireMachines().actif) || MACHINE_VIDE;
// Un nom tapé par l'utilisateur ne doit jamais être lu comme du HTML
const proteger = texte => texte.replace(/[&<>"']/g, c=>`&#${c.charCodeAt(0)};`);
// Accepte 12,5 comme 12.5 ; renvoie NaN si ce n'est pas un nombre positif
function lireNombre(texte){
  const t=texte.trim().replace(',','.');
  return /^\d*\.?\d+$|^\d+\.$/.test(t) && Number(t)>0 ? Number(t) : NaN;
}
const fr = n => String(n).replace('.',',');

const arrondi = n => n>=10 ? Math.round(n) : Math.round(n*10)/10;
const arrondiBas = n => n>=10 ? Math.floor(n) : Math.floor(n*10)/10;

// --- Formules ---
// Rotation : N = 1000 x Vc / (pi x D)
const formuleRotation = (vc,d) => 1000*vc/(Math.PI*d);
// Avance de la table : Vf = N x Z x fz
const formuleAvance = (n,z,fz) => n*z*fz;

// Avance par dent de départ, en mm
function fzDepart(matiere,outil,d){
  const v=avances[matiere][outil];
  if(outil==='plaquettes') return v;
  return Math.max(0.001, Math.round(Math.min(FZ_MAXI, v*d/100)*1000)/1000);
}

const nomsTypes = {courroie:'Courroie', boite:'Boîte'};
const plusLent = liste => liste.reduce((x,r)=>r.n<x.n ? r : x);
const plusRapide = liste => liste.reduce((x,r)=>r.n>x.n ? r : x);

// Choisit la vitesse à sélectionner : la plus haute de la fraiseuse sans dépasser le calcul
function choisirVitesse(calcul,machine){
  const permis=listeReglages(machine).filter(r=>!machine.maxi||r.n<=machine.maxi);
  if(permis.length){
    const dessous=permis.filter(r=>r.n<=calcul);
    if(dessous.length) return plusRapide(dessous);
    return {...plusLent(permis), alerte:'Même la vitesse la plus lente de la fraiseuse dépasse la vitesse calculée.'};
  }
  if(machine.maxi && calcul>machine.maxi) return {n:machine.maxi, alerte:'Limité à la vitesse maxi de la fraiseuse.'};
  return {n:arrondiBas(calcul), alerte:machine.maxi ? '' : 'Vérifiez la vitesse maxi de la fraiseuse (onglet Machines).'};
}

// Avance à la main : un repère facile à compter
const texteMain = vf => vf>=30 ? `${fr(Math.round(vf/6)/10)} mm par seconde` : `1 mm en ${Math.round(60/vf)} secondes`;

// Le même repère en tours de manivelle, mm = déplacement pour un tour
function texteManivelle(vf,mm){
  const tours=vf/60/mm, secondes=1/tours;
  const rythme=tours>=1 ? '' : ` <span class="insecable">(1 tour en ${fr(secondes>=10 ? Math.round(secondes) : Math.round(secondes*10)/10)} s)</span>`;
  const nombre=tours>=0.01 ? fr(Math.round(tours*100)/100) : 'moins de 0,01';
  return `${nombre} tour${tours>=2 ? 's' : ''} par seconde${rythme}`;
}

// Pareil pour l'avance de la table
function choisirAvance(calcul,machine){
  if(!machine.avances.length) return {n:arrondiBas(calcul)};
  const liste=machine.avances.map(n=>({n})), dessous=liste.filter(r=>r.n<=calcul);
  if(dessous.length) return plusRapide(dessous);
  return {n:arrondiBas(calcul), alerte:`Même l'avance la plus lente de la table (${fr(plusLent(liste).n)} mm/min) est trop rapide : avancez à la main, plus lentement.`};
}

// --- Onglets ---
function ouvrirOnglet(evt, nomOnglet){
  document.querySelectorAll('.tabcontent').forEach(t=>t.style.display='none');
  document.querySelectorAll('.tablink').forEach(b=>b.classList.remove('active'));
  el(nomOnglet).style.display='block';
  evt.currentTarget.classList.add('active');
}

// --- Saisie ---
function choisirTravail(t){
  travail=t;
  const trou=t==='percage';
  // Le perçage a ses propres outils, et pas de dents
  const outils=trou ? nomsForets : nomsOutils, avant=el('outil').value;
  el('outil').innerHTML='';
  Object.entries(outils).forEach(([cle,nom])=>el('outil').add(new Option(nom,cle)));
  el('outil').value=outils[avant] ? avant : 'ars';
  el('btnFraisage').classList.toggle('actif',!trou);
  el('btnPercage').classList.toggle('actif',trou);
  el('zoneDents').style.display=el('zoneFz').style.display=trou ? 'none' : 'block';
  el('labelDiametre').textContent=trou ? 'Diamètre du foret (mm) :' : 'Diamètre de la fraise (mm) :';
  afficherChoixOutil();
  remplirValeurs();
}

// Vc et fz de départ, selon la matière et l'outil
function remplirValeurs(){
  el('vc').value=fr((travail==='percage' ? percage : matieres)[el('matiere').value][el('outil').value]);
  fzModifie=false;
  remplirFz();
  suivreOutil();
  effacerResultat();
}

// L'avance par dent suit le diamètre, sauf si l'utilisateur a tapé la sienne
function remplirFz(){
  if(travail==='percage'||fzModifie) return;
  const outil=el('outil').value, d=lireNombre(el('diametre').value);
  const connu=outil==='plaquettes'||!isNaN(d);
  el('fz').value=connu ? fr(fzDepart(el('matiere').value,outil,d)) : '';
  el('aideFz').textContent=connu ? 'Valeur de départ, modifiable.' : 'Se remplit toute seule avec le diamètre.';
}

// --- Calcul ---
function calculer(){
  const trou=travail==='percage';
  const d=lireNombre(el('diametre').value), vc=lireNombre(el('vc').value);
  const avecAvance=!trou&&el('dents').value.trim()!=='';
  const z=avecAvance ? lireNombre(el('dents').value) : null;
  const fz=avecAvance ? lireNombre(el('fz').value) : null;
  const erreur=isNaN(d) ? 'Entrez un diamètre valide.'
    : avecAvance&&!Number.isInteger(z) ? 'Entrez un nombre de dents entier, par exemple 4.'
    : isNaN(vc) ? 'Entrez une vitesse de coupe Vc valide.'
    : avecAvance&&isNaN(fz) ? 'Entrez une avance par dent fz valide.' : '';
  if(erreur){
    alert(erreur);
    return;
  }
  const matiere=el('matiere').value, outil=el('outil').value, machine=lireMachine();
  const calcul=formuleRotation(vc,d), choix=choisirVitesse(calcul,machine);
  // L'avance part de la vitesse vraiment sélectionnée, pas de la vitesse calculée
  const calculAvance=avecAvance ? formuleAvance(choix.n,z,fz) : null;
  const avance=avecAvance ? choisirAvance(calculAvance,machine) : null;

  const lignes=[];
  if(machine.nom) lignes.push(`<strong>Fraiseuse :</strong> ${proteger(machine.nom)}`);
  lignes.push(`<strong>${trou ? 'Perçage' : 'Fraise'} :</strong> Ø ${fr(d)} mm${avecAvance ? `, ${z} dent${z>1 ? 's' : ''}` : ''}`);
  lignes.push(`${matiere}, ${(trou ? nomsForets : nomsOutils)[outil]}`);
  lignes.push(`<strong>Vc :</strong> ${fr(vc)} m/min${avecAvance ? ` · <strong>fz :</strong> ${fr(fz)} mm` : ''}`);
  lignes.push(`<strong>Vitesse calculée :</strong> ${fr(arrondi(calcul))} tr/min`);
  if(avecAvance) lignes.push(`<strong>Avance calculée :</strong> ${fr(arrondi(calculAvance))} mm/min`);
  if(avecAvance&&(!machine.avances.length||avance.alerte)){
    lignes.push(`<strong>À la main :</strong> environ ${texteMain(calculAvance)}`);
    if(machine.manivelle) lignes.push(`<strong>Manivelle :</strong> ${texteManivelle(calculAvance,machine.manivelle)}`);
  }
  const alertes=[choix.alerte, avance&&avance.alerte].filter(Boolean).map(a=>`<div class="alerte">${a}</div>`).join('');
  const mien=lireOutils().find(o=>String(o.id)===el('choixOutil').value);
  if(mien&&mien.nom) lignes.splice(machine.nom ? 1 : 0,0,`<strong>Outil :</strong> ${proteger(mien.nom)}`);
  const details=lignes.join('<br>');
  const conseil=trou||avecAvance ? '' : '<div class="aide">Entrez le nombre de dents pour avoir aussi l\'avance de la table.</div>';
  const reglage=choix.texte ? `<div class="reglage">${choix.texte}</div>` : '';
  const rotation=`${fr(choix.n)} tr/min`, table=avecAvance ? `${fr(avance.n)} mm/min` : '';
  el('result').innerHTML=`<div class="big">${rotation}</div>${reglage}${table ? `<div class="titre-avance">Avance de la table</div><div class="big">${table}</div>` : ''}${details}${alertes}${conseil}`;
  el('grandResultat').innerHTML=rotation+(table ? `<br>${table}` : '');
  el('overlayInfo').innerHTML=reglage+details;

  // Même calcul déjà présent : on le remonte en haut avec son résultat à jour
  const ligne={travail,machine:machine.id||null,d,z,vc,fz,matiere,outil};
  const data=lireHistorique().filter(h=>!Object.keys(ligne).every(k=>h[k]===ligne[k]));
  data.unshift({...ligne,n:choix.n,vf:avecAvance ? avance.n : null});
  ecrireHistorique(data);
  afficherHistorique();
}

function effacerResultat(){
  el('result').innerHTML='Entrez le diamètre pour calculer.';
  el('grandResultat').innerText='';
}

function resetForm(){
  el('diametre').value='';
  el('dents').value='';
  el('matiere').selectedIndex=0;
  el('outil').selectedIndex=0;
  choisirTravail('fraisage');
}

// --- Mes outils, page principale ---
const texteOutil = o => [`Ø ${fr(o.d)}`, o.z ? `${o.z} dent${o.z>1 ? 's' : ''}` : '', nomsCourts[o.outil], o.nom].filter(Boolean).join(' · ');
const outilsTries = t => lireOutils().filter(o=>o.travail===t).sort((a,b)=>a.d-b.d||a.z-b.z);

function afficherChoixOutil(){
  const liste=outilsTries(travail), choix=el('choixOutil');
  el('zoneMesOutils').style.display=liste.length ? 'block' : 'none';
  el('labelMesOutils').textContent=travail==='percage' ? 'Mes forets :' : 'Mes fraises :';
  choix.innerHTML='';
  choix.add(new Option('Autre, à saisir',''));
  liste.forEach(o=>choix.add(new Option(texteOutil(o),o.id)));
  suivreOutil();
}

// Garde la liste d'accord avec les cases : outil reconnu, ou « Autre »
function suivreOutil(){
  const d=lireNombre(el('diametre').value), z=lireNombre(el('dents').value);
  const pareils=outilsTries(travail).filter(o=>o.d===d&&o.outil===el('outil').value&&(travail==='percage'||o.z===z));
  if(!pareils.some(o=>String(o.id)===el('choixOutil').value)) el('choixOutil').value=pareils.length ? pareils[0].id : '';
}

function choisirOutil(){
  const o=lireOutils().find(x=>String(x.id)===el('choixOutil').value);
  el('diametre').value=o ? fr(o.d) : '';
  el('dents').value=o&&o.z ? o.z : '';
  if(o) el('outil').value=o.outil;
  remplirValeurs();
}

// --- Mes outils, onglet ---
let outilEdite=null; // id de l'outil à modifier, null = nouvel outil

function modifierOutil(id){
  const o=lireOutils().find(x=>x.id===id);
  outilEdite=o ? id : null;
  if(o) el('typeOutil').value=`${o.travail}|${o.outil}`; // sinon on garde le type, pour enchaîner les ajouts
  el('dOutil').value=o ? fr(o.d) : '';
  el('zOutil').value=o&&o.z ? o.z : '';
  el('nomOutil').value=o ? o.nom : '';
  el('btnOutil').textContent=o ? 'Enregistrer' : 'Ajouter';
  el('btnAnnulerOutil').style.display=o ? 'block' : 'none';
  changerTypeOutil();
}

function changerTypeOutil(){
  el('zoneDentsOutil').style.display=el('typeOutil').value.startsWith('percage') ? 'none' : 'block';
}

function enregistrerOutil(){
  const [t,outil]=el('typeOutil').value.split('|');
  const d=lireNombre(el('dOutil').value), z=t==='percage' ? null : lireNombre(el('zOutil').value);
  const nom=el('nomOutil').value.trim();
  const data=lireOutils();
  const erreur=isNaN(d) ? 'Entrez un diamètre valide.'
    : z!==null&&!Number.isInteger(z) ? 'Entrez un nombre de dents entier, par exemple 4.'
    : data.some(o=>o.id!==outilEdite&&o.travail===t&&o.outil===outil&&o.d===d&&o.z===z&&o.nom===nom) ? 'Cet outil est déjà enregistré. Donnez-lui un autre nom pour les distinguer.' : '';
  if(erreur){
    alert(erreur);
    return;
  }
  const o={id:outilEdite===null ? Math.max(0,...data.map(x=>x.id))+1 : outilEdite, travail:t, outil, d, z, nom};
  ecrireOutils(outilEdite===null ? [...data,o] : data.map(x=>x.id===o.id ? o : x));
  modifierOutil(null);
  outilsChanges();
}

function outilsChanges(){
  afficherOutils();
  afficherChoixOutil();
  effacerResultat();
}

function afficherOutils(){
  const zone=el('listeOutils'), liste=[...outilsTries('fraisage'),...outilsTries('percage')];
  zone.textContent=liste.length ? '' : 'Aucun outil enregistré.';
  liste.forEach(o=>{
    const ligne=document.createElement('div');
    const texte=document.createElement('span');
    texte.className='entry-text';
    texte.textContent=(o.travail==='percage' ? 'Foret ' : 'Fraise ')+texteOutil(o);
    texte.onclick=()=>{ modifierOutil(o.id); window.scrollTo(0,0); };
    const suppr=document.createElement('span');
    suppr.className='delete-btn';
    suppr.textContent='❌';
    suppr.onclick=()=>{
      if(!confirm(`Supprimer « ${texte.textContent} » ?`)) return;
      ecrireOutils(lireOutils().filter(x=>x.id!==o.id));
      if(outilEdite===o.id) modifierOutil(null);
      outilsChanges();
    };
    ligne.append(texte,suppr);
    zone.appendChild(ligne);
  });
}

// --- Choix de la fraiseuse, page principale ---
function activerMachine(id){
  ecrireMachines({...lireMachines(), actif:id});
  afficherChoixMachine();
  effacerResultat();
}

function afficherChoixMachine(){
  const {actif,machines}=lireMachines();
  el('zoneMachine').style.display=machines.length ? 'block' : 'none';
  el('choixMachine').innerHTML='';
  machines.forEach(t=>el('choixMachine').add(new Option(t.nom,t.id)));
  if(machines.length) el('choixMachine').value=actif;
}

// --- Mes fraiseuses ---
let edition=null;       // id de la fraiseuse affichée dans le formulaire, null = nouvelle fraiseuse
let nonEnregistre=false;

function modifierMachine(id){
  if(nonEnregistre&&!confirm('Abandonner les modifications non enregistrées ?')){
    el('machineEditee').value=edition===null ? 'nouveau' : edition;
    return;
  }
  edition=id;
  afficherMachine();
}

// Réglages d'une fraiseuse : {id, nom, type, harnais, moteurs, positions, valeurs:{'0|1|A':200}, maxi, avances:[20,40], manivelle:mm par tour}
// Clé d'une case : gamme lente (0 ou 1) | vitesse du moteur | position de la boîte
const cleCase = (h,m,p) => `${h}|${m}|${p}`;

// Toutes les combinaisons possibles de la fraiseuse, gamme rapide d'abord
function combinaisons(t){
  const liste=[];
  (t.harnais ? [0,1] : [0]).forEach(h=>{
    for(let m=1;m<=t.moteurs;m++) (t.positions.length ? t.positions : ['']).forEach(p=>liste.push({h,m,p,cle:cleCase(h,m,p)}));
  });
  return liste;
}

// Les combinaisons remplies, avec le texte des réglages à faire
function listeReglages(t){
  return combinaisons(t).filter(c=>t.valeurs[c.cle]).map(c=>{
    const texte=[];
    if(t.harnais) texte.push(`Gamme : ${c.h ? 'lente' : 'rapide'}`);
    if(c.p) texte.push(`${nomsTypes[t.type]||'Boîte'} : ${c.p}`);
    if(t.moteurs>1) texte.push(`Moteur : vitesse ${c.m}`);
    return {n:t.valeurs[c.cle], harnais:c.h===1, texte:texte.map(x=>`<span class="insecable">${x}</span>`).join(' · ')};
  });
}

let valeursSaisies={}; // texte de chaque case, gardé quand on change la forme du tableau

function lireForme(){
  return {
    type:el('typeVitesses').value,
    harnais:el('aHarnais').value==='oui',
    moteurs:Number(el('moteurs').value),
    // lettres, chiffres et - + . seulement, sans doublon
    positions:[...new Set(el('positions').value.split(/[\s,;\/]+/).map(p=>p.replace(/[^\p{L}\p{N}+.-]/gu,'')).filter(Boolean))].slice(0,24),
  };
}

function dessinerTableau(){
  const t=lireForme(), zone=el('tableau');
  el('labelPositions').textContent=t.type==='courroie' ? 'Positions de la courroie :' : 'Positions de la boîte :';
  zone.innerHTML='';
  let groupe='';
  combinaisons(t).forEach(c=>{
    const titre=[];
    if(t.harnais) titre.push(c.h ? 'Gamme lente' : 'Gamme rapide');
    if(t.moteurs>1) titre.push(`moteur vitesse ${c.m}`);
    const nom=titre.join(', ') || 'Vitesses';
    if(nom!==groupe){
      groupe=nom;
      const h=document.createElement('h3');
      h.textContent=nom.charAt(0).toUpperCase()+nom.slice(1);
      zone.appendChild(h);
    }
    const ligne=document.createElement('label');
    ligne.className='ligne-vitesse';
    const texte=document.createElement('span');
    texte.textContent=c.p ? `${nomsTypes[t.type]} ${c.p}` : 'Vitesse';
    const champ=document.createElement('input');
    champ.type='text';
    champ.inputMode='decimal';
    champ.autocomplete='off';
    champ.placeholder='tr/min';
    champ.dataset.cle=c.cle;
    champ.value=valeursSaisies[c.cle]||'';
    champ.oninput=()=>{ valeursSaisies[c.cle]=champ.value; signalerModif(); };
    ligne.append(texte,champ);
    zone.appendChild(ligne);
  });
}

function changerForme(){
  dessinerTableau();
  signalerModif();
}
function signalerModif(){
  nonEnregistre=true;
  el('etatMachine').textContent='Modifications non enregistrées : touchez Enregistrer.';
}

function enregistrerMachine(){
  const t=lireForme();
  const data=lireMachines();
  t.nom=el('nomMachine').value.trim();
  if(!t.nom){
    alert('Donnez un nom à la fraiseuse.');
    return;
  }
  if(data.machines.some(x=>x.id!==edition&&x.nom.toLowerCase()===t.nom.toLowerCase())){
    alert('Une autre fraiseuse porte déjà ce nom.');
    return;
  }
  const texteMaxi=el('maxi').value.trim();
  t.maxi=texteMaxi ? lireNombre(texteMaxi) : null;
  t.valeurs={};
  // Avances séparées par un espace ; la virgule reste une décimale
  t.avances=[...new Set(el('avances').value.split(/[\s;\/]+/).filter(Boolean).map(lireNombre))].sort((a,b)=>a-b);
  const texteManiv=el('manivelle').value.trim();
  t.manivelle=texteManiv ? lireNombre(texteManiv) : null;
  let faux=Number.isNaN(t.manivelle) || texteMaxi!=='' && isNaN(t.maxi) || t.avances.some(isNaN);
  combinaisons(t).forEach(c=>{
    const texte=(valeursSaisies[c.cle]||'').trim();
    if(!texte) return;
    const n=lireNombre(texte);
    if(isNaN(n)) faux=true;
    t.valeurs[c.cle]=n;
  });
  if(faux){
    alert('Entrez seulement des nombres dans les vitesses, les avances et la manivelle, séparés par un espace.');
    return;
  }
  const liste=Object.values(t.valeurs);
  if(t.maxi&&liste.length&&Math.min(...liste)>t.maxi){
    alert('La vitesse maxi est plus petite que toutes les vitesses du tableau.');
    return;
  }
  const ancien=trouverMachine(edition);
  t.id=ancien ? ancien.id : Math.max(0,...data.machines.map(x=>x.id),...lireHistorique().map(h=>h.machine||0))+1;
  ecrireMachines({
    actif:t.id, // la fraiseuse enregistrée devient celle de la page principale
    machines:ancien ? data.machines.map(x=>x.id===t.id ? t : x) : [...data.machines,t],
  });
  edition=t.id;
  toutAfficher();
}

function supprimerMachine(){
  const t=trouverMachine(edition);
  if(!t){
    nonEnregistre=false; // nouvelle fraiseuse jamais enregistrée : on vide le formulaire
    afficherMachine();
    return;
  }
  if(!confirm(`Supprimer la fraiseuse « ${t.nom} » ?`)) return;
  const data=lireMachines();
  const machines=data.machines.filter(x=>x.id!==t.id);
  const premier=machines.length ? machines[0].id : null;
  ecrireMachines({actif:data.actif===t.id ? premier : data.actif, machines});
  edition=premier;
  toutAfficher();
}

function toutAfficher(){
  afficherMachine();
  afficherChoixMachine();
  afficherHistorique();
  effacerResultat();
}

function afficherMachine(){
  nonEnregistre=false;
  const liste=el('machineEditee');
  liste.innerHTML='';
  lireMachines().machines.forEach(x=>liste.add(new Option(x.nom,x.id)));
  liste.add(new Option('+ Nouvelle fraiseuse','nouveau'));
  liste.value=edition===null ? 'nouveau' : edition;
  const t=trouverMachine(edition) || MACHINE_VIDE;
  el('nomMachine').value=t.nom||'';
  el('typeVitesses').value=t.type||'boite'; // version 1 : toujours une boîte
  el('aHarnais').value=t.harnais ? 'oui' : 'non';
  el('moteurs').value=String(t.moteurs);
  el('positions').value=t.positions.join(' ');
  el('maxi').value=t.maxi ? fr(t.maxi) : '';
  el('manivelle').value=t.manivelle ? fr(t.manivelle) : '';
  el('avances').value=t.avances.map(fr).join(' ');
  valeursSaisies={};
  Object.entries(t.valeurs).forEach(([cle,n])=>valeursSaisies[cle]=fr(n));
  dessinerTableau();
  const reglages=listeReglages(t), lignes=[];
  if(reglages.length) lignes.push(`<strong>${reglages.length} vitesse(s) :</strong> ${reglages.map(r=>r.n).sort((a,b)=>a-b).map(fr).join(' · ')}`);
  if(t.maxi) lignes.push(`<strong>Maxi :</strong> ${fr(t.maxi)} tr/min`);
  if(t.avances.length) lignes.push(`<strong>Avances :</strong> ${t.avances.map(fr).join(' · ')} mm/min`);
  if(t.manivelle) lignes.push(`<strong>Manivelle :</strong> ${fr(t.manivelle)} mm par tour`);
  el('etatMachine').innerHTML=lignes.length ? 'Enregistré<br>'+lignes.join('<br>') : edition===null ? 'Nouvelle fraiseuse : remplissez les cases puis touchez Enregistrer.' : 'Aucune vitesse enregistrée : l\'appli affiche la vitesse calculée.';
}

// --- Historique ---
function afficherHistorique(){
  const zone=el('history');
  zone.innerHTML='';
  const plusieurs=lireMachines().machines.length>1;
  lireHistorique().forEach((item,i)=>{
    const ligne=document.createElement('div');
    const texte=document.createElement('span');
    texte.className='entry-text';
    const machine=trouverMachine(item.machine), trou=item.travail==='percage';
    texte.textContent=[
      `${trou ? 'Perçage ' : ''}Ø ${fr(item.d)}${item.z ? ` Z${item.z}` : ''} → ${fr(item.n)} tr/min${item.vf ? `, ${fr(item.vf)} mm/min` : ''}`,
      plusieurs&&machine ? machine.nom : '', item.matiere].filter(Boolean).join(' | ');
    texte.onclick=()=>{
      if(matieres[item.matiere]) el('matiere').value=item.matiere;
      if(machine) activerMachine(item.machine);
      choisirTravail(item.travail); // crée la liste d'outils du travail
      el('outil').value=item.outil;
      el('diametre').value=fr(item.d);
      el('dents').value=item.z||'';
      remplirValeurs();
      el('vc').value=fr(item.vc);
      if(item.fz&&fr(item.fz)!==el('fz').value){ el('fz').value=fr(item.fz); fzTape(); }
      calculer();
    };
    const suppr=document.createElement('span');
    suppr.className='delete-btn';
    suppr.textContent='❌';
    suppr.onclick=()=>{ const d=lireHistorique(); d.splice(i,1); ecrireHistorique(d); afficherHistorique(); };
    ligne.append(texte,suppr);
    zone.appendChild(ligne);
  });
}

function supprimerHistorique(){
  localStorage.removeItem(CLE_HISTORIQUE);
  afficherHistorique();
}

// --- Plein écran ---
function ouvrirResult(){
  if(!el('grandResultat').innerText) return;
  el('fullscreenResult').style.display='flex';
  ajusterTailleTexte(el('grandResultat'));
}
function fermerResult(){
  el('fullscreenResult').style.display='none';
}
function ajusterTailleTexte(e){
  const largeur=e.parentElement.offsetWidth-40;
  let taille=10;
  e.style.fontSize=taille+'px';
  while(e.scrollWidth<largeur && taille<500){ taille+=2; e.style.fontSize=taille+'px'; }
  if(e.scrollWidth>largeur) e.style.fontSize=(taille-2)+'px';
}
window.addEventListener('resize',()=>{
  if(el('fullscreenResult').style.display==='flex') ajusterTailleTexte(el('grandResultat'));
});

// --- Démarrage ---
function ajouterCarte(liste,nom,valeurs){
  const li=document.createElement('li');
  li.innerHTML=`<div>${nom}</div><div class="carte-detail">${Object.entries(valeurs).map(([cle,v])=>`<span>${cle} : ${fr(v)}</span>`).join('')}</div>`;
  el(liste).appendChild(li);
}
Object.entries(matieres).forEach(([nom,v])=>{
  el('matiere').add(new Option(nom,nom));
  ajouterCarte('listeVc',nom,{HSS:v.ars, Carbure:v.carbure, Plaquettes:v.plaquettes});
  ajouterCarte('listeFz',nom,{HSS:fzDepart(nom,'ars',10), Carbure:fzDepart(nom,'carbure',10), Plaquettes:fzDepart(nom,'plaquettes',10)});
  ajouterCarte('listePercage',nom,{HSS:percage[nom].ars, Carbure:percage[nom].carbure});
});
function fzTape(){
  fzModifie=el('fz').value.trim()!=='';
  el('aideFz').textContent=fzModifie ? 'Votre valeur. Videz la case puis changez le diamètre pour revenir à celle de départ.' : '';
}
Object.entries(typesOutils).forEach(([cle,nom])=>el('typeOutil').add(new Option(nom,cle)));
el('typeOutil').onchange=changerTypeOutil;
el('choixOutil').onchange=choisirOutil;
['matiere','outil'].forEach(id=>el(id).onchange=remplirValeurs);
['typeVitesses','aHarnais','moteurs'].forEach(id=>el(id).onchange=changerForme);
el('positions').oninput=changerForme;
['maxi','nomMachine','avances','manivelle'].forEach(id=>el(id).oninput=signalerModif);
el('choixMachine').onchange=()=>activerMachine(Number(el('choixMachine').value));
el('machineEditee').onchange=()=>{ const v=el('machineEditee').value; modifierMachine(v==='nouveau' ? null : Number(v)); };
el('diametre').addEventListener('input',remplirFz);
el('fz').addEventListener('input',fzTape);
['diametre','dents'].forEach(id=>el(id).addEventListener('input',suivreOutil));
['diametre','dents','vc','fz'].forEach(id=>el(id).addEventListener('input',effacerResultat));
choisirTravail('fraisage');
modifierOutil(null);
afficherOutils();
edition=lireMachines().actif;
afficherMachine();
afficherChoixMachine();
afficherHistorique();

// --- Mode hors ligne ---
if('serviceWorker' in navigator){
  navigator.serviceWorker.register('service-worker.js').catch(err=>console.error('Erreur SW:',err));
}
