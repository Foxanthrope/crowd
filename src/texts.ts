// Everything Crowd writes, in English, French, Spanish, German and Italian, in that order. ASCII only: the BUSY Bar's
// fonts have no accents.

export const LANGS = ["en", "fr", "es", "de", "it"] as const;
export type Lang = (typeof LANGS)[number];

const T: Record<string, [string, string, string, string, string]> = {
  m_poll: ["POLL", "SONDAGE", "ENCUESTA", "UMFRAGE", "SONDAGGIO"],
  m_quiz: ["QUIZ", "QUIZ", "QUIZ", "QUIZ", "QUIZ"],
  m_wall: ["WALL", "MUR", "MURO", "WAND", "BACHECA"],
  d_poll: ["Everyone votes from their phone", "Chacun vote depuis son telephone", "Todos votan desde su movil", "Alle stimmen am Handy ab", "Tutti votano dal telefono"],
  d_quiz: ["Right answers and speed score", "Bonnes reponses et rapidite", "Aciertos y rapidez puntuan", "Richtig und schnell gibt Punkte", "Risposte giuste e velocita"],
  d_wall: ["Messages from phones, you approve", "Messages des telephones, tu valides", "Mensajes de los moviles, tu apruebas", "Nachrichten vom Handy, du gibst frei", "Messaggi dai telefoni, tu approvi"],
  scan: ["Scan to join", "Scanne pour jouer", "Escanea para unirte", "Scannen zum Mitmachen", "Inquadra per entrare"],
  phones: ["phones", "telephones", "moviles", "Handys", "telefoni"],
  phone: ["phone", "telephone", "movil", "Handy", "telefono"],
  room: ["Room", "Salle", "Sala", "Raum", "Stanza"],
  go: ["START: GO", "START: GO", "START: VAMOS", "START: LOS", "START: VIA"],
  wheel_mode: ["WHEEL: MODE", "MOLETTE: MODE", "RUEDA: MODO", "RAD: MODUS", "ROTELLA: MODO"],
  lobby_foot: ["WHEEL: mode  START: go  BACK: quit", "MOLETTE: mode  START: go  BACK: quitter", "RUEDA: modo  START: ir  BACK: salir", "RAD: Modus  START: los  BACK: Ende", "ROTELLA: modo  START: via  BACK: esci"],
  question: ["QUESTION", "QUESTION", "PREGUNTA", "FRAGE", "DOMANDA"],
  quick: ["QUICK VOTE", "VOTE RAPIDE", "VOTO RAPIDO", "SCHNELLE WAHL", "VOTO RAPIDO"],
  quick_hint: ["Ask your question out loud", "Pose ta question a voix haute", "Haz tu pregunta en voz alta", "Stell deine Frage laut", "Fai la domanda ad alta voce"],
  ready_foot: ["START: open the vote  WHEEL: question", "START: ouvrir le vote  MOLETTE: question", "START: abrir el voto  RUEDA: pregunta", "START: Abstimmung  RAD: Frage", "START: apri il voto  ROTELLA: domanda"],
  open_s: ["VOTE NOW!", "VOTEZ !", "VOTAD!", "STIMMT AB!", "VOTATE!"],
  votes: ["votes", "votes", "votos", "Stimmen", "voti"],
  vote1: ["vote", "vote", "voto", "Stimme", "voto"],
  get_ready: ["GET READY!", "PRETS ?", "PREPARADOS", "BEREIT?", "PRONTI?"],
  auto_foot: ["AUTO: next soon  START: now", "AUTO: suite bientot  START: tout de suite", "AUTO: sigue pronto  START: ya", "AUTO: gleich weiter  START: jetzt", "AUTO: tra poco  START: subito"],
  ok_close: ["OK: close the vote", "OK: fermer le vote", "OK: cerrar el voto", "OK: Abstimmung beenden", "OK: chiudi il voto"],
  closed_foot: ["START: next  WHEEL: QR  BACK: lobby", "START: suivante  MOLETTE: QR  BACK: salle", "START: siguiente  RUEDA: QR  BACK: sala", "START: weiter  RAD: QR  BACK: Raum", "START: avanti  ROTELLA: QR  BACK: stanza"],
  wins: ["WINS", "GAGNE", "GANA", "GEWINNT", "VINCE"],
  tie: ["TIE", "EGALITE", "EMPATE", "GLEICHSTAND", "PAREGGIO"],
  no_votes: ["NO VOTES", "AUCUN VOTE", "SIN VOTOS", "KEINE STIMMEN", "NESSUN VOTO"],
  right: ["RIGHT:", "REPONSE:", "CORRECTA:", "RICHTIG:", "GIUSTA:"],
  board: ["LEADERBOARD", "CLASSEMENT", "CLASIFICACION", "RANGLISTE", "CLASSIFICA"],
  final: ["FINAL SCORES", "SCORES FINAUX", "RESULTADO FINAL", "ENDSTAND", "CLASSIFICA FINALE"],
  board_foot: ["START: next question  BACK: lobby", "START: question suivante  BACK: salle", "START: siguiente  BACK: sala", "START: naechste Frage  BACK: Raum", "START: prossima  BACK: stanza"],
  final_foot: ["START: play again  BACK: lobby", "START: rejouer  BACK: salle", "START: otra vez  BACK: sala", "START: nochmal  BACK: Raum", "START: di nuovo  BACK: stanza"],
  nobody: ["Nobody scored yet", "Personne n'a encore marque", "Nadie ha puntuado", "Noch keine Punkte", "Nessun punto ancora"],
  winner: ["WINNER", "GAGNANT", "GANADOR", "SIEGER", "VINCITORE"],
  anon: ["Guest", "Invite", "Invitado", "Gast", "Ospite"],
  wall_empty: ["Write from your phone: scan the code", "Ecris depuis ton telephone : scanne le code", "Escribe desde tu movil: escanea el codigo", "Schreib vom Handy: scanne den Code", "Scrivi dal telefono: inquadra il codice"],
  messages: ["messages", "messages", "mensajes", "Nachrichten", "messaggi"],
  waiting: ["waiting", "en attente", "en espera", "wartend", "in attesa"],
  approve: ["OK: SHOW", "OK: AFFICHER", "OK: MOSTRAR", "OK: ZEIGEN", "OK: MOSTRA"],
  reject: ["START: SKIP", "START: REFUSER", "START: DESCARTAR", "START: ABLEHNEN", "START: SCARTA"],
  wall_foot: ["OK: show  START: skip  WHEEL: browse", "OK: afficher  START: refuser  MOLETTE: parcourir", "OK: mostrar  START: descartar  RUEDA: ver", "OK: zeigen  START: ablehnen  RAD: blaettern", "OK: mostra  START: scarta  ROTELLA: sfoglia"],
  no_new: ["NO NEW MESSAGE", "PAS DE NOUVEAU MESSAGE", "SIN MENSAJES NUEVOS", "KEINE NEUE NACHRICHT", "NESSUN NUOVO MESSAGGIO"],
  host: ["HOST", "ORGA", "ANFITRION", "HOST", "HOST"],
  host_hint: ["Scan to run Crowd from your phone", "Scanne pour piloter Crowd depuis ton tel", "Escanea para dirigir Crowd desde tu movil", "Scannen und Crowd vom Handy steuern", "Scansiona per guidare Crowd dal telefono"],
  host_on: ["Host connected", "Orga connecte", "Anfitrion conectado", "Host verbunden", "Host connesso"],
  host_scan: ["Scan the back", "Scanne le dos", "Escanea detras", "Hinten scannen", "Scansiona dietro"],
  offline: ["No connection", "Pas de connexion", "Sin conexion", "Keine Verbindung", "Nessuna connessione"],
  slow: ["Too many requests: waiting", "Trop de requetes : pause", "Demasiadas peticiones: pausa", "Zu viele Anfragen: Pause", "Troppe richieste: pausa"],
  quota: ["Daily limit hit", "Limite du jour", "Limite diario", "Tageslimit", "Limite del giorno"],
  left: ["left today", "restants", "hoy", "heute", "oggi"],
  new_room: ["NEW ROOM?", "NOUVELLE SALLE ?", "NUEVA SALA?", "NEUER RAUM?", "NUOVA STANZA?"],
  new_room_hint: ["Old links stop working. OK: yes  BACK: no", "Les anciens liens ne marcheront plus. OK: oui  BACK: non", "Los enlaces viejos dejan de ir. OK: si  BACK: no", "Alte Links gehen nicht mehr. OK: ja  BACK: nein", "I vecchi link non vanno piu. OK: si  BACK: no"],
};

export function tr(key: string, lang: Lang): string {
  const row = T[key];
  if (!row) return key;
  return row[LANGS.indexOf(lang)] || row[0];
}
